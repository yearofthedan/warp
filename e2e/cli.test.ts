import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeAll, describe, it } from 'vite-plus/test';

const cli = join(import.meta.dirname, '../src/cli.ts');
let repo: string;
let project: string;

const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
const warp = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { cwd: project, encoding: 'utf8' });

beforeAll(() => {
  repo = mkdtempSync(join(tmpdir(), 'warp-test-'));
  project = join(repo, 'app');
  cpSync(join(import.meta.dirname, '../fixtures/hexagonal-app'), project, { recursive: true });
  git('init', '--quiet');
  git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'base');

  const handle = join(project, 'src/app/handle.ts');
  writeFileSync(
    handle,
    readFileSync(handle, 'utf8').replace("return 'B';", "if (strict) return 'B-';\n    return 'B';"),
  );
  writeFileSync(
    join(project, 'src/domain/audit.ts'),
    "import { handle } from '../app/handle.ts';\n\nexport const audit = handle;\n",
  );
  rmSync(join(project, 'src/stray.ts'));
});

describe('warp diff', () => {
  it('reports only new and worsened findings against the working tree', () => {
    const run = warp('diff', 'HEAD', '--reporter', 'json');
    assert.equal(run.status, 0, run.stderr);
    const delta = JSON.parse(run.stdout);
    type Seen = { key: string; file: string; line: number; was: number; value: number };
    assert.deepEqual(
      delta.added.map((f: Seen) => f.key),
      ['import-outside-reach:src/domain/audit.ts->src/app/handle.ts'],
    );
    assert.deepEqual(
      delta.worsened.map((f: Seen) => [f.key, `${f.file}:${f.line}`, f.was, f.value]),
      [
        ['module-cycle:src/adapters+src/app+src/domain', 'src/domain/audit.ts:1', 3, 6],
        ['complex-function:src/app/handle.ts:grade', 'src/app/handle.ts:12', 10, 12],
      ],
    );
  });

  it('compares two commits', () => {
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'head');
    const run = warp('diff', 'HEAD~1..HEAD', '--fail');
    assert.equal(run.status, 1);
    assert.match(run.stdout, /1 new finding, 2 worsened, 2 resolved\./);
    assert.match(
      run.stdout,
      /src\/domain\/audit.ts \(project.domain src\/domain\) imports src\/app\/handle.ts \(project.app src\/app\), which is outside domain's reach/,
    );
  });

  it('prints a hook response only when there is a delta', () => {
    const changed = JSON.parse(warp('diff', 'HEAD~1..HEAD', '--reporter', 'claude-hook').stdout);
    assert.equal(changed.hookSpecificOutput.hookEventName, 'PostToolUse');
    assert.match(changed.hookSpecificOutput.additionalContext, /new: src\/domain\/audit.ts:1/);
    assert.equal(warp('diff', 'HEAD', '--reporter', 'claude-hook').stdout, '');
  });

  it('compares from the merge base with three dots', () => {
    const run = warp('diff', 'HEAD~1...HEAD', '--reporter', 'json');
    assert.equal(run.status, 0, run.stderr);
    assert.equal(JSON.parse(run.stdout).added.length, 1);
  });

  it('refuses a malformed range', () => {
    const run = warp('diff', 'HEAD~1..HEAD..HEAD');
    assert.equal(run.status, 2);
    assert.match(run.stderr, /is not a range/);
  });

  it('resolves the project path when reached through a symlink', () => {
    const link = join(mkdtempSync(join(tmpdir(), 'warp-link-')), 'repo');
    symlinkSync(repo, link);
    const config = join(link, 'app/warp.yaml');
    const run = spawnSync(process.execPath, [cli, 'diff', 'HEAD~1..HEAD', '--reporter', 'json', '--config', config], {
      cwd: project,
      encoding: 'utf8',
    });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(JSON.parse(run.stdout).added.length, 1);
  });

  it('counts a base from before the project existed as having no findings', () => {
    const fresh = mkdtempSync(join(tmpdir(), 'warp-fresh-'));
    const run = (args: string[], cwd = fresh) => execFileSync('git', args, { cwd, encoding: 'utf8' });
    run(['init', '--quiet']);
    writeFileSync(join(fresh, 'README.md'), 'before\n');
    run(['add', '.']);
    run(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'before']);
    cpSync(join(import.meta.dirname, '../fixtures/hexagonal-app'), join(fresh, 'app'), { recursive: true });
    run(['add', '.']);
    run(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'add app']);
    const diffed = spawnSync(process.execPath, [cli, 'diff', 'HEAD~1..HEAD', '--reporter', 'json'], {
      cwd: join(fresh, 'app'),
      encoding: 'utf8',
    });
    assert.equal(diffed.status, 0, diffed.stderr);
    assert.equal(JSON.parse(diffed.stdout).added.length, 14);
    assert.equal(run(['worktree', 'list']).trim().split('\n').length, 1);
  });

  it('compares two commits the same whatever the working tree holds', () => {
    const run = () => warp('diff', 'HEAD~1..HEAD', '--reporter', 'json').stdout;
    const clean = run();
    rmSync(join(repo, '.git/warp-cache'), { recursive: true });
    rmSync(join(project, 'src/domain/audit.ts'));
    writeFileSync(join(project, 'src/domain/draft.ts'), "export { handle } from '../app/handle.ts';\n");
    try {
      assert.equal(run(), clean);
    } finally {
      git('checkout', '--quiet', '.');
      rmSync(join(project, 'src/domain/draft.ts'));
    }
  });

  it('leaves no worktrees behind', () => {
    assert.equal(git('worktree', 'list').trim().split('\n').length, 1);
  });
});

describe('warp diff in a workspace', () => {
  it('finds nothing new in an unchanged package that imports a sibling through its own node_modules', () => {
    const dir = mkdtempSync(join(tmpdir(), 'warp-workspace-'));
    const write = (file: string, text: string) => {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), text);
    };
    const run = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
    write('.gitignore', 'node_modules\n');
    write('warp.yaml', 'project: { ruleset: [warp:boundaries], modules: { packages: { dir: "packages/*" } } }\n');
    write(
      'tsconfig.json',
      '{ "compilerOptions": { "module": "nodenext", "noEmit": true }, "include": ["packages"] }\n',
    );
    write('packages/one/package.json', '{ "name": "one", "type": "module", "types": "./index.ts" }\n');
    write('packages/one/index.ts', 'export const one = 1;\n');
    write(
      'packages/two/index.ts',
      "import { lib } from 'lib';\nimport { one } from 'one';\n\nexport const two = one + lib;\n",
    );
    write('packages/two/node_modules/lib/index.d.ts', 'export const lib: number;\n');
    symlinkSync('../../one', join(dir, 'packages/two/node_modules/one'));
    run('init', '--quiet');
    run('add', '.');
    run('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'base');
    const diffed = spawnSync(process.execPath, [cli, 'diff', 'HEAD', '--reporter', 'json'], {
      cwd: dir,
      encoding: 'utf8',
    });
    assert.deepEqual(JSON.parse(diffed.stdout), { added: [], worsened: [], resolved: [], loosened: [] }, diffed.stderr);
  });
});

describe('warp check --threads', () => {
  const reportThreads = `--import=data:text/javascript,${encodeURIComponent(
    "import { isMainThread } from 'node:worker_threads'; import { writeSync } from 'node:fs'; if (!isMainThread) writeSync(2, 'thread;');",
  )}`;
  const check = (...flags: string[]) => {
    const dir = mkdtempSync(join(tmpdir(), 'warp-threads-'));
    cpSync(join(import.meta.dirname, '../fixtures/hexagonal-app'), dir, { recursive: true });
    return spawnSync(process.execPath, [cli, 'check', ...flags], {
      cwd: dir,
      encoding: 'utf8',
      env: { ...process.env, NODE_OPTIONS: reportThreads },
    });
  };

  it('reads files in as many threads as it is given, one by default, and reports the same findings', () => {
    const [one, three] = [check(), check('--threads', '3')];
    assert.equal(one.stderr, '');
    assert.equal(three.stderr, 'thread;thread;');
    assert.deepEqual([three.status, three.stdout], [one.status, one.stdout]);
  });

  it('refuses anything but a whole number of 1 or more', () => {
    for (const threads of ['0', '1.5', 'auto', '']) {
      const run = check(`--threads=${threads}`);
      assert.equal(run.status, 2);
      assert.equal(run.stderr, `--threads takes a whole number of 1 or more, not ${threads || "''"}\n`);
    }
  });
});

describe('warp diff --since-last-run', () => {
  let dir: string;
  const commit = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
  const added = () =>
    JSON.parse(
      spawnSync(process.execPath, [cli, 'diff', 'HEAD', '--since-last-run', '--reporter', 'json'], {
        cwd: dir,
        encoding: 'utf8',
      }).stdout,
    ).added.map((f: { key: string }) => f.key);
  const write = (file: string, text: string) => writeFileSync(join(dir, file), text);

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'warp-since-'));
    cpSync(join(import.meta.dirname, '../fixtures/hexagonal-app'), dir, { recursive: true });
    commit('init', '--quiet');
    commit('add', '.');
    commit('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'base');
  });

  it('reports each new finding once, at the run after the edit that made it', () => {
    write('src/domain/audit.ts', "import { handle } from '../app/handle.ts';\n\nexport const audit = handle;\n");
    assert.ok(added().includes('import-outside-reach:src/domain/audit.ts->src/app/handle.ts'));
    write('src/domain/other.ts', 'export const other = 1;\n');
    assert.deepEqual(added(), []);
  });

  it('starts again from HEAD when HEAD moves, so a pulled finding is not put on the next edit', () => {
    const audit = readFileSync(join(dir, 'src/domain/audit.ts'), 'utf8');
    rmSync(join(dir, 'src/domain/audit.ts'));
    assert.ok(!added().includes('import-outside-reach:src/domain/audit.ts->src/app/handle.ts'));
    write('src/domain/audit.ts', audit);
    commit('add', '.');
    commit('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'audit');
    assert.deepEqual(added(), []);
  });
});

describe('warp diff from a linked checkout', () => {
  let tool: string;
  let dir: string;
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [join(tool, 'src/cli.ts'), ...args], { cwd: dir, encoding: 'utf8' });
  const cached = () => readdirSync(join(dir, '../.git/warp-cache'));

  beforeAll(() => {
    tool = mkdtempSync(join(tmpdir(), 'warp-tool-'));
    const own = join(import.meta.dirname, '..');
    cpSync(join(own, 'src'), join(tool, 'src'), { recursive: true });
    cpSync(join(own, 'package.json'), join(tool, 'package.json'));
    symlinkSync(join(own, 'node_modules'), join(tool, 'node_modules'));

    const repo = mkdtempSync(join(tmpdir(), 'warp-linked-'));
    dir = join(repo, 'app');
    cpSync(join(import.meta.dirname, '../fixtures/hexagonal-app'), dir, { recursive: true });
    execFileSync('git', ['init', '--quiet'], { cwd: repo });
    execFileSync('git', ['add', '.'], { cwd: repo });
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'base'], {
      cwd: repo,
    });
  });

  it('redoes a cached base and its facts when a built-in rule changes, and drops the old entries', () => {
    assert.deepEqual(JSON.parse(run('diff', 'HEAD', '--reporter', 'json').stdout).added, []);
    const first = cached();
    assert.equal(first.length, 2);
    const rule = join(tool, 'src/builtins/code/complex-function/rule.ts');
    writeFileSync(
      rule,
      readFileSync(rule, 'utf8').replace(
        'key: `complex-function:${file.path}:${name}`',
        'key: `complex-function:${file.path}#${name}`',
      ),
    );
    const delta = JSON.parse(run('diff', 'HEAD', '--reporter', 'json').stdout);
    assert.deepEqual([delta.added, delta.resolved], [[], []]);
    assert.equal(cached().length, 2);
    assert.deepEqual(
      cached().filter((entry) => first.includes(entry)),
      [],
    );
  });
});

describe('a warp.yaml with a plugin', () => {
  let dir: string;
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8' });
  const commit = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });

  beforeAll(() => {
    const outsideAnyPackageJson = mkdtempSync(join(tmpdir(), 'warp-plugin-'));
    dir = join(outsideAnyPackageJson, 'wt');
    cpSync(join(import.meta.dirname, '../fixtures/custom-rule'), dir, { recursive: true });
    commit('init', '--quiet');
    commit('add', '.');
    commit('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'base');
  });

  it('is found without --config and runs the plugin rule on the modules that turn it on', () => {
    const checked = run('check', '--reporter', 'json');
    assert.equal(checked.status, 0, checked.stderr);
    assert.deepEqual(JSON.parse(checked.stdout).findings, [
      {
        rule: 'wt/no-ports-through-application',
        key: 'wt/no-ports-through-application:src/ui/orderForm.ts->src/application/ports/orderStore.ts',
        file: 'src/ui/orderForm.ts',
        line: 1,
        module: '(project):ui',
        value: 1,
        message:
          'src/ui/orderForm.ts reaches the port src/application/ports/orderStore.ts through src/application/index.ts. Call a use case instead of holding the port.',
        docs: 'https://example.com/rules/no-ports-through-application',
      },
    ]);
  });

  it("redoes a cached base when the plugin's code changes", () => {
    assert.deepEqual(JSON.parse(run('diff', 'HEAD', '--reporter', 'json').stdout).added, []);
    const rule = join(dir, 'rules/noPortsThroughApplication.ts');
    writeFileSync(rule, readFileSync(rule, 'utf8').replace('${file.path}->${edge.to}', '${file.path}=>${edge.to}'));
    const delta = JSON.parse(run('diff', 'HEAD', '--reporter', 'json').stdout);
    assert.deepEqual([delta.added, delta.resolved], [[], []]);
  });
});

describe('warp check', () => {
  it('tells Claude once that a claude-hook run failed, then exits 1 so the hook warns without blocking', () => {
    writeFileSync(join(project, 'bad.yaml'), 'project: 3\n');
    writeFileSync(join(project, 'worse.yaml'), 'project: [\n');
    const hook = (config: string) => warp('diff', 'HEAD', '--config', config, '--reporter=claude-hook');
    const context = (run: ReturnType<typeof warp>) => JSON.parse(run.stdout).hookSpecificOutput.additionalContext;

    const first = hook('bad.yaml');
    assert.equal(first.status, 0, first.stderr);
    assert.match(
      context(first),
      /^Warp architecture feedback is unavailable, so edits are not checked: warp config: bad.yaml:1: project: expected a mapping/,
    );
    const again = hook('bad.yaml');
    assert.deepEqual([again.status, again.stdout], [1, '']);
    assert.match(context(hook('worse.yaml')), /unavailable.*warp config: .*worse\.yaml:2: /);
    assert.equal(hook('warp.yaml').status, 0);
    assert.match(context(hook('bad.yaml')), /unavailable/);
  });
});

describe('rulesets', () => {
  let dir: string;
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8' });
  const commit = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });

  beforeAll(() => {
    dir = join(mkdtempSync(join(tmpdir(), 'warp-ruleset-')), 'app');
    cpSync(join(import.meta.dirname, '../fixtures/hexagonal-app'), dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n');
    commit('init', '--quiet');
    commit('add', '.');
    commit('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'base');
  });

  it('diffs both sides with the config of the working tree, so a rule it tightens adds no findings by itself', () => {
    const cachesTheBaseFirst = run('diff', 'HEAD', '--reporter', 'json');
    assert.deepEqual(JSON.parse(cachesTheBaseFirst.stdout).added, []);
    const config = join(dir, 'warp.yaml');
    writeFileSync(config, readFileSync(config, 'utf8').replace('maxLines: 15', 'maxLines: 10'));
    const delta = JSON.parse(run('diff', 'HEAD', '--reporter', 'json').stdout);
    assert.deepEqual([delta.added, delta.worsened, delta.resolved], [[], [], []]);
  });

  it('reports each finding a loosened setting hides, beside what the setting was at the base, without failing', () => {
    const config = join(dir, 'warp.yaml');
    const base = commit('show', 'HEAD:warp.yaml');
    writeFileSync(config, base.replace('complex-function: { max: 4 }', 'complex-function: { max: 20 }'));
    const text = run('diff', 'HEAD', '--fail');
    assert.equal(text.status, 0, `${text.stdout}${text.stderr}`);
    assert.match(
      text.stdout,
      /^loosened: src\/app\/handle\.ts:12 \[complex-function\] .* \(complex-function max 4 → 20 at src\/app\)$/m,
    );
    assert.match(text.stdout, /0 new findings, 0 worsened, 0 resolved, 1 loosened\.$/m);
    writeFileSync(
      config,
      base.replace(
        'app: { dir: src/app, dependencies: [domain] }',
        'app: { dir: src/app, dependencies: [domain], ruleset: { rules: { complex-function: off } } }',
      ),
    );
    const off = JSON.parse(run('diff', 'HEAD', '--reporter', 'json').stdout);
    assert.deepEqual(
      off.loosened.map((finding: { rule: string; loosened: unknown }) => [finding.rule, finding.loosened]),
      [['complex-function', { rule: 'complex-function', module: 'src/app', change: 'off' }]],
    );
    writeFileSync(config, base);
  });
});

describe('a warp.yaml with archetypes', () => {
  let dir: string;
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8' });
  const commit = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });

  beforeAll(() => {
    dir = join(mkdtempSync(join(tmpdir(), 'warp-archetypes-')), 'app');
    cpSync(join(import.meta.dirname, '../fixtures/archetypes'), dir, { recursive: true });
    commit('init', '--quiet');
    commit('add', '.');
    commit('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'base');
  });

  it('reports only the loose files and imports a change adds', () => {
    writeFileSync(join(dir, 'src/loose.ts'), 'export const loose = 1;\n');
    writeFileSync(
      join(dir, 'src/domain/order.test.ts'),
      "import { order } from './order.ts';\nimport { main } from '../main.ts';\n\nexport const checksTotal = (): boolean => order(1).total === 1 && main() !== '';\n",
    );
    const delta = JSON.parse(run('diff', 'HEAD', '--reporter', 'json').stdout);
    assert.deepEqual(
      delta.added.map((finding: { key: string }) => finding.key),
      [
        'unclaimed-file:src/loose.ts',
        'import-outside-reach:src/domain/order.test.ts->src/main.ts',
        'dead-config:grant:layer.tests.dependencies->testing',
        'dead-config:grant:project.test.provides.testing->node:*',
      ],
    );
  });
});

describe('a package.json that asks for another version of warp', () => {
  let dir: string;
  const { version } = JSON.parse(readFileSync(join(import.meta.dirname, '../package.json'), 'utf8'));
  const run = (cwd: string, ...args: string[]) =>
    spawnSync(process.execPath, [cli, ...args], { cwd: join(dir, cwd), encoding: 'utf8' });
  const ask = (asked: string) =>
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ devDependencies: { '@yearofthedan/warp': asked } }));

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'warp-version-'));
    cpSync(join(import.meta.dirname, '../fixtures/hexagonal-app'), join(dir, 'app'), { recursive: true });
    writeFileSync(join(dir, 'app/newer.yaml'), 'aKeyThisVersionLacks: 1\n');
  });

  it('stops every command before the config is read', () => {
    ask('0.0.1');
    for (const args of [['check'], ['diff', 'HEAD'], ['model']]) {
      const stopped = run('app/src', ...args, '--config', '../newer.yaml');
      assert.equal(stopped.status, 2);
      assert.ok(
        stopped.stderr.startsWith(`warp ${version} is running, but ../../package.json asks for 0.0.1. `),
        stopped.stderr,
      );
    }
  });

  it('runs when the versions match', () => {
    ask(version);
    const ran = run('app', 'check');
    assert.equal(ran.status, 0, ran.stderr);
  });
});
