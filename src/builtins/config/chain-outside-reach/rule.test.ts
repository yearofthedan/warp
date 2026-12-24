import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import type { Declared, FileFacts, Route } from '../../../domain/facts/facts.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import { chainOutsideReach } from './rule.ts';

const dirs = ['moves', 'workspace', 'files', 'log'];
const folders: Folders = {
  folders: (dir) => (dir === '' ? dirs : []),
  exists: (path) => dirs.includes(path),
};

const [mover, helper, scope, inner, disk, log] = [
  'moves/mover.ts',
  'moves/helper.ts',
  'workspace/scope.ts',
  'workspace/inner.ts',
  'files/disk.ts',
  'log/log.ts',
] as const;

const member = (file: string, name: string, at: string): Declared => ({ file, name, member: at });
const throughScope = member(scope, 'Scope', 'disk');
const rename = member(disk, 'Disk', 'rename');
const exists = member(disk, 'Disk', 'exists');
const route = (line: number, ...members: Declared[]): Route => ({ line, members });

const facts = (path: string, routes: Route[] = [], imports: string[] = []): FileFacts => ({
  path,
  lines: 1,
  imports: imports.map((to) => ({ from: path, to, specifier: to, names: ['x'], typeOnly: true, line: 1 })),
  externals: [],
  unresolved: [],
  members: { members: [], links: [] },
  functions: [],
  classes: [],
  chains: [],
  routes,
  joins: [],
  exports: [],
  mentions: [],
});

const yaml = (moves: string, files = '') => `
project:
  ruleset: { rules: { chain-outside-reach: on } }
  modules:
    moves: { dir: moves, dependencies: [${moves}] }
    workspace: { dir: workspace, exposes: { files: [scope.ts] }, dependencies: [files, log] }
    files: { dir: files${files} }
    log: { dir: log }
`;

const run = (routes: Route[], { imports = [] as string[], config: text = yaml('workspace') } = {}) => {
  const config = loadConfigData(parse(text), { builtins: { rules: [chainOutsideReach] } }).config;
  const files = [facts(mover, routes, imports), ...[helper, scope, inner, disk, log].map((path) => facts(path))];
  const model = resolveModel(
    config,
    folders,
    files.map((file) => file.path),
  );
  return checkModel(config, model, { files }, [chainOutsideReach]);
};

const keys = (...args: Parameters<typeof run>) => run(...args).map(({ key }) => key);

describe('chain-outside-reach', () => {
  it("reports a member used outside the reader's reach through a module inside it", () => {
    assert.deepEqual(
      run([route(4, throughScope, rename), route(7, throughScope, exists), route(9, throughScope, rename)]),
      [
        {
          rule: 'chain-outside-reach',
          key: 'chain-outside-reach:moves/mover.ts->workspace/scope.ts#Scope.disk->files/disk.ts',
          file: mover,
          line: 4,
          module: 'moves',
          value: 2,
          message:
            'moves/mover.ts (project.moves moves) uses, through Scope.disk, Disk.rename and Disk.exists of files/disk.ts (project.files files), ' +
            "which is outside moves's reach. Have workspace offer what moves needs, or add files to " +
            'project.moves.dependencies.',
          details: {
            from: 'moves',
            through: throughScope,
            to: 'files',
            uses: [
              { line: 4, ...rename },
              { line: 7, ...exists },
              { line: 9, ...rename },
            ],
          },
        },
      ],
    );
  });

  it('reports each way into a module on its own', () => {
    const other = member(scope, 'Scope', 'spare');
    assert.deepEqual(keys([route(1, throughScope, rename), route(2, other, rename)]), [
      'chain-outside-reach:moves/mover.ts->workspace/scope.ts#Scope.disk->files/disk.ts',
      'chain-outside-reach:moves/mover.ts->workspace/scope.ts#Scope.spare->files/disk.ts',
    ]);
  });

  it('reports only the first module a route reaches', () => {
    assert.deepEqual(keys([route(1, throughScope, rename, member(log, 'Log', 'write'))]), [
      'chain-outside-reach:moves/mover.ts->workspace/scope.ts#Scope.disk->files/disk.ts',
    ]);
  });

  it('allows a module the reader depends on', () => {
    assert.deepEqual(keys([route(1, throughScope, rename)], { config: yaml('workspace, files') }), []);
  });

  it('leaves a module the file imports from to import-outside-reach', () => {
    assert.deepEqual(keys([route(1, throughScope, rename)], { imports: [disk] }), []);
  });

  it('allows a type kept private by the module that hands it over, since no dependency can name it', () => {
    assert.deepEqual(keys([route(1, throughScope, member(inner, 'Inner', 'value'))]), []);
  });

  it("needs a module in the reader's reach to go through, other than the reader's own", () => {
    const write = member(log, 'Log', 'write');
    assert.deepEqual(keys([route(1, rename, write)]), []);
    assert.deepEqual(keys([route(1, rename, throughScope)]), []);
    assert.deepEqual(keys([route(1, member(helper, 'Helper', 'disk'), rename)]), []);
  });

  it('says only to offer it when declaring the dependency would make a loop', () => {
    const config = yaml('workspace', ', dependencies: [moves]');
    assert.match(
      run([route(1, throughScope, rename)], { config })[0]!.message,
      /Have workspace offer what moves needs\.$/,
    );
  });

  it('is silent on a file in no module, which has no reach', () => {
    const config = yaml('workspace').replace('dir: moves,', 'files: [moves/helper.ts],');
    assert.deepEqual(keys([route(1, throughScope, rename)], { config }), []);
  });

  it('is silent where the rule is off', () => {
    const config = yaml('workspace').replace(
      '[workspace] }',
      '[workspace], ruleset: { rules: { chain-outside-reach: off } } }',
    );
    assert.deepEqual(keys([route(1, throughScope, rename)], { config }), []);
  });
});
