import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import { undeclaredPublicSurface } from './rule.ts';

const paths = ['cli/run.ts', 'cli/db/store.ts', 'sdk/api.ts', 'orders/a.ts', 'refunds/b.ts'];

const folders: Folders = {
  folders: (dir) => (dir === '' ? ['cli', 'sdk', 'orders', 'refunds', 'styles'] : dir === 'cli' ? ['db'] : []),
  exists: () => true,
};

const run = (modules: string, archetypes = '') => {
  const yaml = `
project:
  ruleset: { rules: { undeclared-public-surface: on } }
  modules:
${modules.replaceAll(/^/gm, '    ')}
${archetypes}`;
  const config = loadConfigData(parse(yaml), { builtins: { rules: [undeclaredPublicSurface] } }).config;
  return checkModel(config, resolveModel(config, folders, paths), { files: [] }, [undeclaredPublicSurface]);
};

const reported = (modules: string, archetypes?: string) =>
  run(modules, archetypes).map(({ key }) => key.replace('undeclared-public-surface:', ''));

describe('undeclared-public-surface', () => {
  it('reports a public folder that names no surface', () => {
    assert.deepEqual(run('cli: { dir: cli, public: true }'), [
      {
        rule: 'undeclared-public-surface',
        key: 'undeclared-public-surface:project.cli',
        file: 'warp.yaml',
        line: 1,
        value: 1,
        message:
          "project.cli doesn't say which of its files are used from outside the project, so public: true on cli " +
          'counts every export there as used. Name those files with exposes or entry.',
        details: { declaredIn: 'project.cli', modules: ['cli'] },
      },
    ]);
  });

  it('reports one that writes exposes: all, which is the default', () => {
    assert.deepEqual(reported('cli: { dir: cli, public: true, exposes: all }'), ['project.cli']);
  });

  it('passes a public folder with an entry or an exposes, whatever it names', () => {
    for (const surface of [
      'entry: run.ts',
      'exposes: { files: [run.ts] }',
      "exposes: { files: ['**'] }",
      'exposes: []',
      'exposes: [db], modules: { db: { dir: db } }',
    ])
      assert.deepEqual(reported(`cli: { dir: cli, public: true, ${surface} }`), [], surface);
  });

  it('passes a folder that is not public, and a public files module', () => {
    assert.deepEqual(reported("cli: { dir: cli }\nsdk: { files: 'sdk/*.ts', public: true }"), []);
  });

  it('passes a public folder with no files for the mark to cover', () => {
    assert.deepEqual(reported('styles: { dir: styles, public: true }'), []);
  });

  it('judges a public folder by its own surface, not by that of the modules inside or around it', () => {
    const inner = 'modules: { db: { dir: db, public: true } }';
    assert.deepEqual(reported(`cli: { dir: cli, public: true, ${inner} }`), ['project.cli', 'project.cli.db']);
    assert.deepEqual(reported(`cli: { dir: cli, public: true, exposes: [db], ${inner} }`), ['project.cli.db']);
    assert.deepEqual(reported('cli: { dir: cli, public: true, modules: { db: { dir: db, entry: store.ts } } }'), [
      'project.cli',
    ]);
  });

  describe('with an archetype', () => {
    const uses = 'orders: { dir: orders, archetype: area, public: true }\nrefunds: { dir: refunds, archetype: area }';

    it('passes one whose archetype names the surface', () => {
      assert.deepEqual(reported(uses, 'archetypes: { area: { entry: a.ts } }'), []);
    });

    it('reports the archetype once, with the instances that are public', () => {
      const [finding, ...others] = run(uses, 'archetypes: { area: { description: An area } }');
      assert.deepEqual(others, []);
      assert.deepEqual(finding!.details, { declaredIn: 'area', modules: ['orders'] });
      const [all, ...more] = run(uses, 'archetypes: { area: { public: true } }');
      assert.deepEqual(more, []);
      assert.match(all!.message, /^area doesn't say .* so public: true on orders and refunds counts/);
    });

    it('leaves out the instances that turn the rule off', () => {
      const off = uses.replace('public: true', 'ruleset: { rules: { undeclared-public-surface: off } }');
      const [finding] = run(off, 'archetypes: { area: { public: true } }');
      assert.deepEqual(finding!.details, { declaredIn: 'area', modules: ['refunds'] });
    });
  });
});
