import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeAll, describe, it } from 'vite-plus/test';
import { diskFolders } from './adapters/disk/folders.ts';
import { gitRepository } from './adapters/git/repository.ts';
import { typescriptAnalyzer } from './adapters/typescript/project.ts';
import { projectFacts } from './app/projectFacts.ts';
import type { Overlay } from './app/ports.ts';

let repo: string;
let committed: string;
let overlay: Overlay;

const factsIn = (top: string, from?: Overlay) =>
  projectFacts(() => typescriptAnalyzer().open(join(top, 'app'), ['tsconfig.json'], from)).sort((a, b) =>
    a.path.localeCompare(b.path),
  );

const write = (file: string, text: string) => {
  mkdirSync(dirname(join(repo, file)), { recursive: true });
  writeFileSync(join(repo, file), text);
};

beforeAll(() => {
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repo });
  repo = realpathSync(mkdtempSync(join(tmpdir(), 'warp-commit-')));
  committed = realpathSync(mkdtempSync(join(tmpdir(), 'warp-committed-')));
  const compilerOptions = { module: 'nodenext', noEmit: true, allowImportingTsExtensions: true, allowJs: true };
  write('.gitignore', 'node_modules\n');
  write('tsconfig.base.json', JSON.stringify({ compilerOptions }));
  write('app/tsconfig.json', JSON.stringify({ extends: '../tsconfig.base.json', include: ['src'] }));
  write('app/src/edited.ts', "import { total } from './old/deleted.ts';\n\nexport const sum = total;\n");
  write('app/src/old/deleted.ts', 'export const total = 1;\n');
  write(
    'app/src/importer.ts',
    "import { sum } from './edited.ts';\nimport { size } from 'shared';\n\nexport const all = sum + size;\n",
  );
  write(
    'app/src/late.ts',
    "import './added.css';\nimport { added } from './added.ts';\n\nexport const late = added;\n",
  );
  write(
    'app/src/loader.cjs',
    "const late = require('./required');\nconst gone = require('./gone');\n\nmodule.exports = [late, gone];\n",
  );
  write('app/src/gone.cjs', 'module.exports = 1;\n');
  write('app/src/gone.js', 'export const gone = 1;\n');
  write('shared/package.json', JSON.stringify({ name: 'shared', types: './index.ts' }));
  write('shared/index.ts', 'export const size = 1;\n');
  git('init', '--quiet');
  git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--quiet', '-m', 'base');
  mkdirSync(join(repo, 'app/node_modules'));
  symlinkSync('../../shared', join(repo, 'app/node_modules/shared'));
  cpSync(repo, committed, { recursive: true, verbatimSymlinks: true });

  write('tsconfig.base.json', JSON.stringify({ compilerOptions: { ...compilerOptions, strict: true } }));
  write('app/src/edited.ts', 'export const sum = 2;\nexport const more = sum;\n');
  rmSync(join(repo, 'app/src/old'), { recursive: true });
  rmSync(join(repo, 'app/src/gone.js'));
  write('app/src/added.ts', 'export const added = 1;\n');
  write('app/src/added.css', '');
  write('app/src/required.js', 'module.exports = 1;\n');
  write('app/src/new/folder.ts', 'export const folder = 1;\n');
  write('shared/index.ts', "export const size = '1';\n");
  overlay = gitRepository(join(repo, 'app')).overlay('HEAD', 'tsconfig.json')!;
});

describe('a commit read over the working tree', () => {
  it('has the facts a checkout of that commit has', () => {
    const facts = factsIn(repo, overlay);
    assert.deepEqual(facts, factsIn(committed));
    assert.notDeepEqual(facts, factsIn(repo));
  });

  it('has the folders and files a checkout of that commit has', () => {
    const seen = (top: string, from?: Overlay) => {
      const { folders, exists } = diskFolders(join(top, 'app'), from);
      return {
        folders: ['.', 'src', 'src/old', 'src/new'].map(folders),
        exists: ['src/old', 'src/old/deleted.ts', 'src/new', 'src/added.ts', 'src/edited.ts', 'src'].map(exists),
      };
    };
    assert.deepEqual(seen(repo, overlay), seen(committed));
    assert.deepEqual(seen(committed), {
      folders: [['src'], ['old'], [], []],
      exists: [true, true, false, false, true, true],
    });
  });
});
