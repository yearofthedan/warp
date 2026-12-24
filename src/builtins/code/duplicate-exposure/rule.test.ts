import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import type { FileFacts, ImportEdge } from '../../../domain/facts/facts.ts';
import { resolveModel } from '../../../domain/model/resolve.ts';
import { duplicateExposure } from './rule.ts';

const reExport = (from: string, to: string, line: number): ImportEdge => ({
  from,
  to,
  specifier: to,
  names: ['name'],
  typeOnly: false,
  reExport: true,
  line,
});

const facts = (path: string, to: readonly string[] = []): FileFacts => ({
  path,
  lines: 1,
  imports: to.map((file, at) => reExport(path, file, at + 1)),
  externals: [],
  unresolved: [],
  members: { members: [], links: [] },
  functions: [],
  classes: [],
  chains: [],
  routes: [],
  joins: [],
  exports: [],
  mentions: [],
});

const disk = {
  folders: (folder: string) => ({ '': ['shop'], shop: ['cart'] })[folder] ?? [],
  exists: () => true,
};

const only = (barrel: string, files: readonly string[]) => {
  const raw = {
    project: {
      ruleset: { rules: { 'duplicate-exposure': 'on' } },
      modules: { shop: { dir: 'shop', modules: { cart: { dir: 'cart' } } } },
    },
  };
  const { config } = loadConfigData(raw, { builtins: { rules: [duplicateExposure] } });
  const paths = [barrel, ...files];
  const model = resolveModel(config, disk, paths);
  const found = checkModel(config, model, { files: [facts(barrel, files), ...files.map((file) => facts(file))] }, [
    duplicateExposure,
  ]);
  assert.equal(found.length, 1);
  return found[0]!;
};

const inShop = (count: number) => ['a', 'b', 'c', 'd', 'e'].slice(0, count).map((name) => `shop/${name}.ts`);

describe('duplicate-exposure', () => {
  it('gives one finding for a barrel, valued by the files it doubles up', () => {
    const { key, line, value, message, details } = only('shop/index.ts', inShop(2));
    assert.deepEqual([key, line, value], ['duplicate-exposure:shop/index.ts', 1, 2]);
    assert.equal(
      message,
      'shop/index.ts (loose in project.shop shop) re-exports 2 files that shop also exposes (shop/a.ts and shop/b.ts), so importers have two ways to the same names. Pick one way in: stop re-exporting them, or take them off what shop exposes.',
    );
    assert.deepEqual(details, {
      modules: ['shop'],
      files: inShop(2),
      edges: [reExport('shop/index.ts', 'shop/a.ts', 1), reExport('shop/index.ts', 'shop/b.ts', 2)],
    });
  });

  it('names every file up to four, then three and how many are left', () => {
    const named = (count: number) => /\((shop\/a.*?)\)/.exec(only('shop/index.ts', inShop(count)).message)?.[1];
    assert.equal(named(4), 'shop/a.ts, shop/b.ts, shop/c.ts and shop/d.ts');
    assert.equal(named(5), 'shop/a.ts, shop/b.ts, shop/c.ts and 2 more');
  });

  it('names each module that exposes a doubled file', () => {
    const { message, details } = only('shop/cart/index.ts', ['shop/cart/item.ts', 'shop/a.ts']);
    assert.match(message, /re-exports 2 files that shop\/cart and shop also expose \(/);
    assert.match(message, /take them off what shop\/cart and shop expose\.$/);
    assert.deepEqual((details as { modules: string[] }).modules, ['shop/cart', 'shop']);
  });
});
