import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import { unclaimedFile } from './rule.ts';

const folders = (all: readonly string[]): Folders => {
  const dirs = new Set(all.flatMap((path) => (path.includes('/') ? [path.slice(0, path.lastIndexOf('/'))] : [])));
  return {
    folders: (folder) => (folder === '' ? [...dirs].sort() : []),
    exists: (path) => all.includes(path) || dirs.has(path),
  };
};

describe('unclaimed-file', () => {
  const yaml = `
project:
  ruleset: { rules: { unclaimed-file: on } }
  modules:
    quiet: { dir: quiet, archetype: leaf, ruleset: { rules: { unclaimed-file: off } } }
    loud: { dir: loud, archetype: leaf }
    flat: { dir: flat }
archetypes:
  leaf: { entry: index.ts, modules: { src: { files: '*.ts' } } }
`;
  const paths = ['stray.ts', 'quiet/a.css', 'loud/c.css', 'loud/d.ts', 'loud/index.ts', 'flat/e.css'];

  it('reports each file in a module with modules that none of them claims, where it is on', () => {
    const config = loadConfigData(parse(yaml)).config;
    const findings = checkModel(config, resolveModel(config, folders(paths), paths), { files: [] }, [unclaimedFile]);
    assert.deepEqual(
      findings.map(({ rule, key, file, module, message }) => [rule, key, file, module, message]),
      [
        [
          'unclaimed-file',
          'unclaimed-file:stray.ts',
          'stray.ts',
          '(project)',
          "stray.ts is in no module of the project, so nothing says what it may import. Add a files module to project that matches it, or move it into a module's folder.",
        ],
        [
          'unclaimed-file',
          'unclaimed-file:loud/c.css',
          'loud/c.css',
          'loud',
          "loud/c.css is in no module of loud (leaf), so nothing says what it may import. Add a files module to leaf that matches it, or move it into a module's folder.",
        ],
      ],
    );
  });

  it('says why an inherited test module leaves a test outside every module', () => {
    const inherited = yaml.replace(
      '  modules:\n',
      "  test: { modules: { unit: { inherited: true, files: ['**/*.test.ts', '**/*.slow.ts'], of: [self] }, e2e: { files: 'e2e/*.ts' } } }\n  modules:\n",
    );
    const files = ['stray.test.ts', 'other.ts', 'loud/d.test.ts'];
    const config = loadConfigData(parse(inherited)).config;
    const findings = checkModel(config, resolveModel(config, folders(files), files), { files: [] }, [unclaimedFile]);
    assert.deepEqual(
      findings.map(({ message }) => message),
      [
        "other.ts is in no module of the project, so nothing says what it may import. Add a files module to project that matches it, or move it into a module's folder.",
        'stray.test.ts is in no module of the project, so nothing says what it may import. project.unit is inherited, so it covers only tests in the folders of modules. Move this test into the folder of the module it tests, or add a test module to project.test.modules that matches it and names what it tests in of.',
      ],
    );
  });
});
