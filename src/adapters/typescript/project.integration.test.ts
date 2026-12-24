import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, it } from 'vite-plus/test';
import { typescriptAnalyzer } from './project.ts';
import type { FileFacts } from '../../domain/facts/facts.ts';

const root = join(import.meta.dirname, '../../../fixtures/facts');
let files: Map<string, FileFacts>;

const factsOf = (projectRoot: string): Map<string, FileFacts> => {
  const project = typescriptAnalyzer().open(projectRoot, ['tsconfig.json']);
  try {
    return new Map([...project.read([...project.hashes.keys()])].map(([file, { facts }]) => [file, facts]));
  } finally {
    project.dispose();
  }
};

beforeAll(() => {
  files = factsOf(root);
});

describe('opening a project', () => {
  it('reads only the files asked for', () => {
    const project = typescriptAnalyzer().open(root, ['tsconfig.json']);
    try {
      assert.deepEqual([...project.read(['src/complexity.ts']).keys()], ['src/complexity.ts']);
      assert.deepEqual([...project.read([]).keys()], []);
    } finally {
      project.dispose();
    }
  });

  it('refuses a project that holds only declaration files', () => {
    const empty = mkdtempSync(join(tmpdir(), 'warp-empty-'));
    try {
      writeFileSync(join(empty, 'tsconfig.json'), JSON.stringify({ files: ['globals.d.ts'] }));
      writeFileSync(join(empty, 'globals.d.ts'), 'declare const extra: number;\n');
      assert.throws(
        () => typescriptAnalyzer().open(empty, ['tsconfig.json']),
        new Error(`${join(empty, 'tsconfig.json')} include no files to check`),
      );
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});

const fn = (name: string) => files.get('src/complexity.ts')?.functions.find((f) => f.name === name);

describe('import graph', () => {
  it('resolves named imports through a barrel to the declaring file, one edge for values and one for types', () => {
    const edges = files.get('src/complexity.ts')?.imports ?? [];
    const named = edges.filter((edge) => edge.line === 3);
    const edge = {
      from: 'src/complexity.ts',
      to: 'src/lib/shapes.ts',
      via: 'src/lib/index.ts',
      specifier: './lib/index.ts',
      line: 3,
    };
    assert.deepEqual(named, [
      { ...edge, names: ['Square'], typeOnly: false },
      { ...edge, names: ['Circle'], typeOnly: true },
    ]);
  });

  it('points side-effect and namespace imports at the file the specifier resolves to, a namespace as *', () => {
    const edges = files.get('src/complexity.ts')?.imports ?? [];
    assert.deepEqual(
      edges.filter((edge) => edge.line < 3).map((edge) => [edge.to, edge.names]),
      [
        ['src/lib/index.ts', []],
        ['src/lib/index.ts', ['*']],
      ],
    );
  });

  it('records re-exports as edges from the barrel', () => {
    const edges = files.get('src/lib/index.ts')?.imports ?? [];
    assert.deepEqual(
      edges.map((edge) => [edge.to, edge.names, edge.reExport]),
      [
        ['src/lib/shapes.ts', ['Circle'], true],
        ['src/lib/shapes.ts', ['Square'], true],
        ['src/lib/shapes.ts', [], true],
      ],
    );
  });

  it('names an import by the name its declaring file exports, not the local alias', () => {
    assert.deepEqual(
      files.get('src/alias.ts')?.imports.map((edge) => edge.names),
      [['Square']],
    );
  });

  it('splits imported names the file exports again from the ones it only uses', () => {
    const edges = files.get('src/relay.ts')?.imports ?? [];
    assert.deepEqual(
      edges.map((edge) => [edge.to, edge.names, edge.typeOnly, edge.reExport ?? false]),
      [
        ['src/lib/shapes.ts', ['Square'], false, true],
        ['src/lib/shapes.ts', ['unit'], false, false],
        ['src/lib/shapes.ts', ['Circle'], true, true],
      ],
    );
  });

  it('keeps a relative import that resolves to no file, and passes one naming a file on disk', () => {
    assert.deepEqual(files.get('src/broken.ts')?.unresolved, [
      { from: 'src/broken.ts', specifier: './lib/shaeps.ts', line: 1 },
    ]);
  });

  it('keeps an import of a package apart, by package name, whether or not it resolves', () => {
    const file = files.get('src/externals.ts')!;
    assert.deepEqual(
      file.externals.map(({ package: name, specifier, names, typeOnly, reExport, line }) => [
        name,
        specifier,
        names,
        typeOnly,
        reExport ?? false,
        line,
      ]),
      [
        ['left-pad', 'left-pad', [], false, false, 1],
        ['node:path', 'node:path', ['join'], false, false, 2],
        ['node:fs', 'fs/promises', ['readFile'], false, false, 3],
        ['@scope/tool', '@scope/tool/plugin', ['Plugin'], true, false, 4],
        ['virtual:config', 'virtual:config', ['Config', 'defineConfig'], false, false, 5],
        ['yaml', 'yaml', ['parse'], false, true, 8],
      ],
    );
    assert.deepEqual(
      file.imports.map((edge) => edge.specifier),
      ['./lib/index.ts'],
    );
  });

  it('follows import(), require(), import = require() and import types whose specifier is a literal', () => {
    const file = files.get('src/inline.ts')!;
    assert.deepEqual(
      file.imports.map((edge) => [edge.line, edge.to, edge.names, edge.typeOnly]),
      [
        [1, 'src/lib/shapes.ts', ['*'], false],
        [5, 'src/lib/index.ts', [], false],
        [6, 'src/lib/shapes.ts', [], false],
        [7, 'src/lib/shapes.ts', [], false],
        [11, 'src/lib/shapes.ts', [], true],
      ],
    );
    assert.deepEqual(
      file.externals.map((external) => [external.line, external.package]),
      [[9, 'left-pad']],
    );
    assert.deepEqual(file.unresolved, [{ from: 'src/inline.ts', specifier: './lib/gone.ts', line: 10 }]);
  });

  it('marks an import type-only when every name declares only a type', () => {
    const hexagonalApp = join(import.meta.dirname, '../../../fixtures/hexagonal-app');
    const order = factsOf(hexagonalApp).get('src/domain/order.ts');
    assert.deepEqual(
      order?.imports.map((edge) => [edge.names, edge.typeOnly]),
      [
        [['saveOrder'], false],
        [['OrderRow'], true],
      ],
    );
  });
});

describe('cognitive complexity', () => {
  it('counts a ternary and direct recursion', () => assert.equal(fn('sum')?.complexity?.total, 2));
  it('counts each parenthesised run of logical operators once', () => assert.equal(fn('mixed')?.complexity?.total, 2));
  it('deepens nesting inside a nested function and counts a labelled jump', () => {
    assert.deepEqual(
      fn('outer')?.complexity?.increments.map((i) => [i.reason, i.amount]),
      [
        ['for', 1],
        ['if', 3],
        ['if', 2],
        ['labelled continue', 1],
      ],
    );
  });
  it('counts recursion through this', () => assert.equal(fn('Tree.walk')?.complexity?.total, 1));
  it('ignores a call to a local that shadows the function name', () =>
    assert.equal(fn('shadowed')?.complexity?.total, 0));
  it('folds nested functions into the outermost one', () => assert.equal(fn('check')?.complexity, undefined));
});

describe('function names', () => {
  it('name a callback by its call and a string first argument', () => {
    const names = [...files.values()].flatMap((m) => m.functions.map((f) => f.name));
    assert.ok(names.includes('<callback to [1, 2].map>'));
    assert.deepEqual(
      files
        .get('src/callbacks.ts')
        ?.functions.map((f) => f.name)
        .slice(1),
      ['<callback to it("first")>', '<callback to it("second")>'],
    );
  });
});

describe('function statements', () => {
  it('links statements that share a this member', () => {
    assert.deepEqual(fn('Counter.bump')?.statements.links, [[0, 2]]);
  });

  it('links a statement to one that uses its variable as a shorthand property', () => {
    const report = files.get('src/shorthand.ts')?.functions.find((f) => f.name === 'report');
    assert.deepEqual(report?.statements.links, [[0, 1]]);
  });
});

describe('file members', () => {
  it("leaves out a directive such as 'use client'", () => {
    const members = files.get('src/directive.ts')?.members.members ?? [];
    assert.deepEqual(
      members.map((m) => m.name),
      ['label'],
    );
  });
});

describe('class members', () => {
  const graph = (name: string, file = 'src/classes.ts') => {
    const facts = files.get(file)?.classes.find((c) => c.name === name);
    const members = facts?.members.members ?? [];
    return {
      members: members.map((m) => `${m.kind} ${m.name}`),
      links: facts?.members.links.map(([a, b]) => `${members[a].name} -> ${members[b].name}`),
    };
  };

  it('reads methods, fields, accessors and inherited fields, and links them through this and the class name', () => {
    assert.deepEqual(graph('Server'), {
      members: [
        'state #buffer',
        'state #handlers',
        'state total',
        'state port',
        'function flush',
        'state count',
        'function add',
        'function listen',
        'function push',
        'function status',
        'state items',
      ],
      links: [
        'total -> #handlers',
        'flush -> #buffer',
        'count -> #handlers',
        'count -> #handlers',
        'add -> #handlers',
        'listen -> port',
        'push -> items',
      ],
    });
  });

  it('links the members a base class uses together, directly or through its other methods', () => {
    assert.deepEqual(graph('Guards', 'src/creators.ts').links, [
      'left -> #shared',
      'globals -> locals',
      'globals -> rest',
      'locals -> rest',
      'first -> second',
      'left -> right',
    ]);
  });

  it('names a class expression by its variable', () => {
    assert.deepEqual(graph('Anonymous'), { members: ['state #n', 'function bump'], links: ['bump -> #n'] });
  });

  it('links statements that share a private member', () => {
    const bump = files.get('src/classes.ts')?.functions.find((f) => f.name === 'Counter2.bump');
    assert.deepEqual(bump?.statements.links, [[0, 1]]);
  });
});

describe('member chains', () => {
  it('records each use of an imported value, and each hop onto a member another project file declares', () => {
    const orders = 'src/lib/orders.ts';
    const chains = files
      .get('src/chains.ts')
      ?.chains.map(({ line, root, hops, call }) => ({ line, ...(root && { root }), hops, call }));
    assert.deepEqual(chains, [
      { line: 5, hops: [{ file: orders, name: 'Order', member: 'cancel' }], call: true },
      {
        line: 7,
        root: { file: orders, name: 'strings' },
        hops: [
          { file: orders, name: 'strings', member: 'header' },
          { file: orders, name: 'strings', member: 'title' },
        ],
        call: false,
      },
      { line: 9, root: { file: orders, name: 'total' }, hops: [], call: true },
      { line: 9, hops: [{ file: orders, name: 'Shipment', member: 'order', data: true }], call: false },
      {
        line: 11,
        root: { file: orders, name: '*' },
        hops: [{ file: orders, name: 'total' }],
        call: true,
      },
      { line: 13, root: { file: orders, name: 'strings' }, hops: [], call: false },
    ]);
  });

  it('marks a hop onto a data field of a type, and not one onto a method, a function field or a class member', () => {
    const hops = files.get('src/ports.ts')?.chains.flatMap((chain) => chain.hops) ?? [];
    assert.deepEqual(
      hops.map(({ member, name, data }) => [member ?? name, data ?? false]),
      [
        ['write', false],
        ['read', false],
        ['size', true],
        ['sku', true],
        ['side', false],
      ],
    );
  });

  it('tells apart the functions that uses are in, counting a callback as part of the function around it', () => {
    const uses = files.get('src/within.ts')?.chains.filter(({ root }) => root) ?? [];
    const functions = [...new Set(uses.map(({ within }) => within))].filter((within) => within !== undefined);
    assert.deepEqual(
      uses.map(({ line, within }) => [line, within === undefined ? 'none' : functions.indexOf(within)]),
      [
        [5, 0],
        [6, 0],
        [10, 1],
        [12, 2],
        [12, 2],
        [19, 3],
        [21, 4],
        [23, 5],
        [27, 'none'],
        [29, 6],
        [32, 'none'],
      ],
    );
  });
});

describe('routes', () => {
  const routesAt = (line: number) =>
    files
      .get('src/routes.ts')
      ?.routes.filter((route) => route.line === line)
      .map(({ members }) => members.map(({ file, name, member }) => `${file}#${name}.${member}`));
  const depot = 'src/lib/depot.ts';
  const disk = [`${depot}#Depot.disk`, `${depot}#Disk.rename`];

  it('records the members a value is read through, in order', () => {
    assert.deepEqual(routesAt(3), [disk]);
  });

  it('follows a value kept in a variable, destructured from one, or destructured from a parameter', () => {
    assert.deepEqual(routesAt(7), [disk]);
    assert.deepEqual(routesAt(12), [disk]);
    assert.deepEqual(routesAt(16), [disk]);
    assert.deepEqual(routesAt(18)?.at(-1), [`${depot}#Site.depot`, ...disk]);
    assert.deepEqual(routesAt(25), [disk]);
  });

  it('follows a call, an await, an index and an optional member', () => {
    assert.deepEqual(routesAt(13), [[`${depot}#Depot.orders`, 'src/lib/orders.ts#Order.cancel']]);
    assert.deepEqual(routesAt(20), [[`${depot}#Depot.open`, `${depot}#Disk.rename`]]);
    assert.deepEqual(routesAt(22), [[`${depot}#Depot.spare`, `${depot}#Disk.rename`]]);
  });

  it('names a member by the type it is read from, not the base type that declares it', () => {
    assert.deepEqual(routesAt(29), [[`${depot}#Town.big`, `${depot}#BigDepot.orders`]]);
  });

  it('names a member of a union without a name by one of its types', () => {
    assert.deepEqual(routesAt(45), [[`${depot}#Town.either`, `${depot}#Disk.rename`]]);
  });

  it("leaves out a single member, and members of an unnamed type, of a library's or of the file's own", () => {
    for (const line of [31, 33, 38, 41, 42]) assert.deepEqual(routesAt(line), []);
  });
});

describe('joins', () => {
  it('records each comparison and key lookup whose two sides are members other project files declare', () => {
    const catalog = 'src/lib/catalog.ts';
    const line = { file: catalog, name: 'Line', member: 'sku' };
    const entry = { file: catalog, name: 'Bundle | Item', member: 'sku' };
    assert.deepEqual(files.get('src/joins.ts')?.joins, [
      { line: 3, kind: 'compare', left: entry, right: line },
      { line: 5, kind: 'key', left: { file: catalog, name: 'Catalog', member: 'entries' }, right: line },
      { line: 7, kind: 'compare', left: line, right: entry },
    ]);
  });
});

describe('guard clauses', () => {
  const links = (name: string) => files.get('src/guard.ts')?.functions.find((fn) => fn.name === name)?.statements.links;

  it('links an if that returns or throws, with no else, to the statement after it', () => {
    assert.deepEqual(links('sync'), [
      [0, 1],
      [1, 2],
      [2, 3],
    ]);
    assert.deepEqual(links('split'), [
      [0, 1],
      [1, 2],
      [3, 4],
    ]);
  });

  it('leaves an if that carries on as a statement of its own', () => {
    assert.deepEqual(links('branch'), [[1, 2]]);
  });
});

describe('exports', () => {
  it('records each name a file exports, at the line that exports it, with the declaration it resolves to', () => {
    const local = 'src/exports/local.ts';
    assert.deepEqual(files.get(local)?.exports, [
      { name: 'one', line: 3, declared: { file: local, name: 'one' } },
      { name: 'two', line: 4, declared: { file: local, name: 'two' } },
      { name: 'three', line: 8, declared: { file: local, name: 'three' } },
      { name: 'tres', line: 8, declared: { file: local, name: 'three' } },
      { name: 'Four', line: 9, declared: { file: local, name: 'Four' } },
      { name: 'default', line: 10, declared: { file: local, name: 'default' } },
    ]);
  });

  it('resolves a re-export to its declaration, a namespace as *, and leaves export * unnamed', () => {
    const local = 'src/exports/local.ts';
    assert.deepEqual(files.get('src/exports/barrel.ts')?.exports, [
      { name: 'one', line: 1, declared: { file: local, name: 'one' } },
      { name: 'trois', line: 1, declared: { file: local, name: 'three' } },
      { name: 'five', line: 2, declared: { file: local, name: 'default' } },
      { name: 'orders', line: 4, declared: { file: 'src/lib/orders.ts', name: '*' } },
    ]);
  });
});

describe('class methods', () => {
  const methods = (name: string) =>
    files.get('src/methods.ts')?.classes.find((found) => found.name === name)?.methods ?? [];

  it('records public methods and function fields with a body, at the line of their implementation', () => {
    assert.deepEqual(
      methods('Library').map(({ name, line }) => [name, line]),
      [
        ['put', 14],
        ['find', 17],
        ['open', 23],
        ['build', 26],
      ],
    );
    assert.deepEqual(
      methods('Room').map(({ name }) => name),
      ['close'],
    );
  });

  it('says which of them a base class or interface declares too, and whether that type is in the project', () => {
    assert.deepEqual(
      [...methods('Library'), ...methods('Bell')].map(({ name, declaredBy }) => [name, declaredBy]),
      [
        ['put', 'project'],
        ['find', undefined],
        ['open', 'project'],
        ['build', undefined],
        ['clear', 'library'],
        ['ring', undefined],
      ],
    );
  });

  it('looks up a static method on the class it extends, and an instance method on its instances', () => {
    assert.deepEqual(
      [...methods('Counter'), ...methods('List')].map(({ name, declaredBy }) => [name, declaredBy]),
      [
        ['enter', 'project'],
        ['create', 'project'],
        ['visit', undefined],
        ['isArray', 'library'],
      ],
    );
  });

  it('names the project class whose method each one overrides', () => {
    const file = 'src/methods.ts';
    assert.deepEqual(
      [...methods('Counter'), ...methods('Library'), ...methods('Bell')].flatMap(({ overrides }) => overrides ?? []),
      [
        { file, name: 'Visitor', member: 'enter' },
        { file, name: 'Visitor', member: 'create' },
        { file, name: 'Room', member: 'open' },
      ],
    );
  });
});

describe('method decorators', () => {
  it('traces each to the package or project file it comes from, whatever the import calls it', () => {
    const [pages] = files.get('src/decorated.ts')?.classes ?? [];
    const server = { specifier: '@web/server' };
    const ours = { file: 'src/decorators.ts', name: 'Ours' };
    assert.deepEqual(
      pages?.methods.map(({ name, decorators }) => [name, decorators]),
      [
        ['list', [{ ...server, name: 'Get' }]],
        ['add', [{ ...server, name: 'Post' }]],
        ['replace', [{ specifier: '@web/server/routes', name: 'Put' }]],
        ['reset', [{ ...server, name: 'default' }]],
        ['both', [ours, { ...server, name: 'Get' }]],
        ['field', [ours]],
        ['near', [{ file: 'src/decorated.ts', name: 'Local' }]],
        ['picked', [{ file: 'src/decorated.ts', name: 'Get' }]],
        ['deep', undefined],
        ['inline', undefined],
        ['unknown', undefined],
        ['plain', undefined],
      ],
    );
  });
});

describe('mentions', () => {
  it('records once per line each name read off a value, taken out of one, or written as a string', () => {
    assert.deepEqual(
      files.get('src/mentions.ts')?.mentions.map(({ name, line }) => `${line} ${name}`),
      ['4 put', '4 a', '5 put', '5 b', '5 c', '6 find', '6 count', '6 rest', '7 open', '8 close', '9 close'],
    );
  });
});
