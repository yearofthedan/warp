import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import type { FileFacts } from '../domain/facts/facts.ts';
import { modelProject } from './check.ts';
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
      read: () => new Map(paths.map((path) => [path, { specifiers: [], facts: facts(path) }])),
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
});
