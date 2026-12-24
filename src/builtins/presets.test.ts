import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { loadConfigData } from '../app/load.ts';
import { type Folders, resolveModel } from '../domain/model/resolve.ts';
import { settings } from '../domain/settings/settings.ts';
import { builtinRules, warp } from './index.ts';

const folders: Folders = { folders: () => ['strings', 'domain'], exists: () => true };

const rulesOffUnder = (preset: string, place: 'module' | 'test') => {
  const ruleset = `ruleset: [${preset}]`;
  const { config } = loadConfigData(
    parse(`
project:
  ruleset: [warp:boundaries, warp:cohesion, warp:cohesion:opinionated, warp:coupling, warp:exposure]
  modules:
    strings: { dir: strings${place === 'module' ? `, ${ruleset}` : ''} }
    domain: { dir: domain }
  test:
    ${place === 'test' ? ruleset : ''}
    modules: { tests: { files: 'strings/*.test.ts' }, domainTests: { files: 'domain/*.test.ts' } }
`),
    { builtins: warp },
  );
  const paths = ['strings/a.ts', 'strings/a.test.ts', 'domain/a.ts', 'domain/a.test.ts'];
  const model = resolveModel(config, folders, paths);
  const settled = settings(config, model);
  const offAt = (id: string) => paths.filter((path) => !settled.atFile(path, id).on);
  return builtinRules.flatMap(({ id }) => (offAt(id).length > 0 ? [[id, offAt(id)]] : []));
};

describe('warp:toolkit', () => {
  it('turns off file cohesion, how widely exports are used and joins on its data, on the module that takes it', () => {
    assert.deepEqual(rulesOffUnder('warp:toolkit', 'module'), [
      ['unrelated-file-parts', ['strings/a.ts']],
      ['overshared-export', ['strings/a.ts']],
      ['wide-interface', ['strings/a.ts']],
      ['over-familiar-file', ['strings/a.ts']],
      ['duplicated-join', ['strings/a.ts']],
    ]);
  });
});

describe('warp:wiring', () => {
  it('turns off the counts of what a module reaches into, on the module that takes it', () => {
    assert.deepEqual(rulesOffUnder('warp:wiring', 'module'), [
      ['scattered-use', ['strings/a.ts']],
      ['too-many-dependencies', ['strings/a.ts']],
    ]);
  });
});

describe('warp:test', () => {
  it('turns off the function measures that describe and it callbacks trip, on test code', () => {
    assert.deepEqual(rulesOffUnder('warp:test', 'test'), [
      ['complex-function', ['strings/a.test.ts', 'domain/a.test.ts']],
      ['unrelated-statements', ['strings/a.test.ts', 'domain/a.test.ts']],
    ]);
  });
});
