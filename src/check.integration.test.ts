import assert from 'node:assert/strict';
import { join } from 'node:path';
import { beforeAll, describe, it } from 'vite-plus/test';
import { diskFolders } from './adapters/typescript/folders.ts';
import { typescriptAnalyzer } from './adapters/typescript/project.ts';
import { projectCheck } from './app/check.ts';
import { warp } from './builtins/index.ts';
import { yamlConfig } from './adapters/config/loadConfig.ts';
import { loadConfig } from './app/load.ts';
import type { Finding } from './domain/rules/rule.ts';

const root = join(import.meta.dirname, '../fixtures/hexagonal-app');
let findings: Finding[];

beforeAll(async () => {
  const { config, rules } = await loadConfig(yamlConfig(join(root, 'warp.yaml')), {
    builtins: warp,
  });
  const adapters = { analyzer: typescriptAnalyzer, foldersAt: diskFolders };
  findings = projectCheck(adapters, config, { rules }).check(root);
});

const byKey = (key: string) => findings.find((finding) => finding.key === key);

describe('check', () => {
  it('reports every rule once per subject', () => {
    assert.deepEqual(findings.map((finding) => finding.key).sort(), [
      'complex-function:src/app/handle.ts:grade',
      'cross-module-reexport:src/app/index.ts->src/domain/order.ts',
      'dead-config:grant:project.adapters.dependencies->app',
      'dead-config:unimported:project.app',
      'duplicate-exposure:src/adapters/index.ts->src/adapters/db/orderRepo.ts',
      'duplicate-exposure:src/app/index.ts->src/app/handle.ts',
      'file-cycle:src/adapters/db/orderRepo.ts+src/adapters/index.ts+src/domain/order.ts',
      'import-outside-reach:src/domain/order.ts->src/adapters/index.ts',
      'import-outside-reach:src/domain/pricing.ts->src/adapters/db/orderRepo.ts',
      'module-cycle:src/adapters+src/domain',
      'unclaimed-file:src/stray.ts',
      'unrelated-file-parts:src/app/handle.ts',
      'unrelated-file-parts:src/domain/pricing.ts',
      'unrelated-statements:src/app/handle.ts:handle',
    ]);
  });

  it('links each finding to its rule page', () => {
    assert.equal(
      byKey('cross-module-reexport:src/app/index.ts->src/domain/order.ts')?.docs,
      'https://github.com/yearofthedan/warp/blob/main/src/builtins/code/cross-module-reexport/README.md',
    );
  });

  it('links a loose file to the unclaimed-file page', () => {
    assert.equal(
      byKey('unclaimed-file:src/stray.ts')?.docs,
      'https://github.com/yearofthedan/warp/blob/main/src/builtins/code/unclaimed-file/README.md',
    );
  });

  it('passes a file over the tripwire whose code is one group', () => {
    assert.equal(byKey('unrelated-file-parts:src/adapters/db/orderRepo.ts'), undefined);
  });
});
