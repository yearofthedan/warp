import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import type { FileFacts } from '../domain/facts/facts.ts';
import { modelProject } from './check.ts';
import type { CachedFacts, FactsStore, Overlay } from './ports.ts';
import { loadConfigData } from './load.ts';

const facts = (path: string): FileFacts => ({
  path,
  lines: 1,
  imports: [],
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

const analyzed = (paths: readonly string[]) => ({
  analyzer: {
    open: () => ({
      digest: 'config',
      hashes: new Map(paths.map((path) => [path, 'v1'])),
      read: () =>
        new Map(paths.map((path) => [path, { specifiers: [], syntaxOf: [], declaredIn: [], facts: facts(path) }])),
      shapes: () => new Map(),
      dispose: () => {},
    }),
  },
  foldersAt: () => ({ folders: () => [], exists: () => true }),
});

describe('modelProject', () => {
  it("leaves warp's own config file out of the project and the model", () => {
    const { config } = loadConfigData(parse("project: { modules: { code: { files: '*.ts' } } }"));
    const { model, project } = modelProject(analyzed(['warp.yaml', 'main.ts']), '.', config);
    assert.deepEqual(
      project.files.map((file) => file.path),
      ['main.ts'],
    );
    assert.equal(model.moduleOf('warp.yaml'), undefined);
  });

  it("stores a commit's facts only when none are stored, to keep the working tree's", () => {
    const { config } = loadConfigData(parse("project: { modules: { code: { files: '*.ts' } } }"));
    const overlay: Overlay = { files: new Map(), removed: new Set(), folders: new Set() };
    let saved: CachedFacts | undefined;
    const facts: FactsStore = { read: () => saved, write: (entry) => void (saved = entry) };
    const run = (path: string, from?: Overlay) => {
      modelProject({ ...analyzed([path]), facts }, '.', config, from);
      return Object.keys(saved!.files);
    };
    assert.deepEqual(run('first.ts', overlay), ['first.ts']);
    assert.deepEqual(run('second.ts', overlay), ['first.ts']);
    assert.deepEqual(run('tree.ts'), ['tree.ts']);
  });
});
