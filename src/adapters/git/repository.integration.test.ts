import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeAll, describe, it } from 'vite-plus/test';
import { gitRepository } from './repository.ts';

describe('changedLines', () => {
  it("lists the project's added lines since a commit, and every line of a file git does not track", () => {
    const repo = mkdtempSync(join(tmpdir(), 'warp-repository-'));
    const project = join(repo, 'app');
    const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
    mkdirSync(project);
    writeFileSync(join(repo, 'outside.ts'), 'a\n');
    writeFileSync(join(project, 'kept.ts'), 'a\nb\nc\nd\n');
    writeFileSync(join(project, 'cut.ts'), 'a\nb\n');
    git('init', '--quiet');
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'base');
    writeFileSync(join(repo, 'outside.ts'), 'changed\n');
    writeFileSync(join(project, 'kept.ts'), 'a\nB\nnew\nc\nd\ne\n');
    writeFileSync(join(project, 'cut.ts'), 'a\n');
    writeFileSync(join(project, 'fresh.ts'), 'x\n');

    assert.deepEqual(gitRepository(project).changedLines('HEAD'), [
      { file: 'kept.ts', from: 2, to: 3 },
      { file: 'kept.ts', from: 6, to: 6 },
      { file: 'fresh.ts', from: 1, to: Number.POSITIVE_INFINITY },
    ]);
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'head');
    assert.deepEqual(gitRepository(project).changedLines('HEAD~1', 'HEAD'), [
      { file: 'fresh.ts', from: 1, to: 1 },
      { file: 'kept.ts', from: 2, to: 3 },
      { file: 'kept.ts', from: 6, to: 6 },
    ]);
  });
});

describe('fileAt', () => {
  it('reads a project file as a commit had it, and nothing for a file the commit lacks', () => {
    const repo = mkdtempSync(join(tmpdir(), 'warp-repository-'));
    const project = join(repo, 'app');
    const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
    mkdirSync(project);
    writeFileSync(join(project, 'warp.yaml'), 'project: {}\n');
    git('init', '--quiet');
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'base');
    writeFileSync(join(project, 'warp.yaml'), 'project: { modules: {} }\n');
    const repository = gitRepository(project);
    const head = repository.commit('HEAD');
    assert.equal(repository.fileAt(head, 'warp.yaml'), 'project: {}');
    assert.equal(repository.fileAt(head, 'missing.yaml'), undefined);
  });
});

describe('overlay', () => {
  let repo: string;
  let project: string;
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' });
  const write = (file: string, text: string) => {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    writeFileSync(join(repo, file), text);
  };

  beforeAll(() => {
    repo = realpathSync(mkdtempSync(join(tmpdir(), 'warp-repository-')));
    project = join(repo, 'app');
    git('init', '--quiet');
    write('.gitignore', 'ignored/\n');
    write('tsconfig.base.json', '{}\n');
    write('app/tsconfig.json', '{}\n');
    write('app/same.ts', 'same\n');
    write('app/edited.ts', 'first é\nsecond\n');
    write('app/old/deleted.ts', '');
    write('app/untracked-now.ts', 'tracked\n');
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'base');
    write('tsconfig.base.json', '{ "files": [] }\n');
    write('app/edited.ts', 'edited\n');
    rmSync(join(project, 'old'), { recursive: true });
    write('app/staged.ts', 'new\n');
    git('add', 'app/staged.ts');
    git('rm', '--cached', '--quiet', 'app/untracked-now.ts');
    write('app/new/untracked.ts', 'new\n');
    write('app/ignored/built.ts', 'built\n');
  });

  it('holds what the commit has where the working tree differs, across the whole repository', () => {
    const { files, removed, folders } = gitRepository(project).overlay('HEAD', 'tsconfig.json')!;
    assert.deepEqual(Object.fromEntries(files), {
      [join(project, 'edited.ts')]: 'first é\nsecond\n',
      [join(project, 'old/deleted.ts')]: '',
      [join(project, 'untracked-now.ts')]: 'tracked\n',
      [join(repo, 'tsconfig.base.json')]: '{}\n',
    });
    assert.deepEqual([...removed].sort(), [join(project, 'new/untracked.ts'), join(project, 'staged.ts')]);
    assert.deepEqual([...folders].sort(), [project, join(project, 'old')]);
  });

  it('is missing when the commit lacks the required file', () => {
    assert.equal(gitRepository(project).overlay('HEAD', 'tsconfig.build.json'), undefined);
  });

  it('holds and lists changes larger than a megabyte', () => {
    write('app/edited.ts', 'export {};\n'.repeat(200_000));
    git('add', '.');
    git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'large');
    write('app/edited.ts', 'export { };\n'.repeat(200_000));
    const repository = gitRepository(project);
    assert.equal(repository.overlay('HEAD', 'tsconfig.json')!.files.get(join(project, 'edited.ts'))!.length, 2_200_000);
    assert.deepEqual(repository.changedLines('HEAD'), [{ file: 'edited.ts', from: 1, to: 200_000 }]);
  });
});
