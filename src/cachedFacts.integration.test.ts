import assert from 'node:assert/strict';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, it } from 'vite-plus/test';
import { typescriptAnalyzer } from './adapters/typescript/project.ts';
import { projectFacts } from './app/projectFacts.ts';
import type { CachedFacts, FactsStore } from './app/ports.ts';

let root: string;
let saved: CachedFacts | undefined;
const store: FactsStore = { read: () => saved, write: (facts) => (saved = structuredClone(facts)) };

const analyze = (facts?: FactsStore) => projectFacts(() => typescriptAnalyzer().open(root, ['tsconfig.json']), facts);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'warp-facts-'));
  cpSync(join(import.meta.dirname, '../fixtures/hexagonal-app'), root, { recursive: true });
  saved = undefined;
});

const reanalyzedAfter = (change: () => void): string[] => {
  saved = undefined;
  analyze(store);
  for (const entry of Object.values(saved!.files)) if (entry.facts) entry.facts.lines = 0;
  change();
  return analyze(store)
    .filter((file) => file.lines > 0)
    .map((file) => file.path)
    .sort();
};

const everyFile = [
  'src/adapters/db/orderRepo.ts',
  'src/adapters/index.ts',
  'src/app/handle.ts',
  'src/app/index.ts',
  'src/domain/order.ts',
  'src/domain/pricing.ts',
  'src/stray.ts',
];

describe('cached facts', () => {
  it('gives the same facts as an uncached analysis, before and after an edit', () => {
    assert.deepEqual(analyze(store), analyze());
    assert.deepEqual(analyze(store), analyze());
    appendFileSync(join(root, 'src/domain/order.ts'), '\nexport const extra = 1;\n');
    assert.deepEqual(analyze(store), analyze());
  });

  it('reanalyzes the files that import the edited one only when what it exports changes', () => {
    const edit = (text: string) => () => appendFileSync(join(root, 'src/app/handle.ts'), text);
    assert.deepEqual(reanalyzedAfter(edit('\nconst inside = 1;\n')), ['src/app/handle.ts']);
    assert.deepEqual(reanalyzedAfter(edit('\nexport const outside = 1;\n')), ['src/app/handle.ts', 'src/app/index.ts']);
  });

  it('reanalyzes a class when only the body of a method it inherits changes', () => {
    const write = (file: string, text: string) => writeFileSync(join(root, 'src/domain', file), text);
    const base = (body: string) =>
      write(
        'base.ts',
        `export abstract class Base {\n  run(): void {\n    ${body}\n  }\n  one(): void {}\n  two(): void {}\n}\n`,
      );
    base('this.one();');
    write(
      'child.ts',
      "import { Base } from './base.ts';\n\nexport class Child extends Base {\n  one(): void {}\n  two(): void {}\n}\n",
    );
    write('caller.ts', "import { Child } from './child.ts';\n\nnew Child().run();\n");
    assert.deepEqual(
      reanalyzedAfter(() => base('this.one();\n    this.two();')),
      ['src/domain/base.ts', 'src/domain/child.ts'],
    );
  });

  it('reanalyzes every file when a global type changes, and the files that name it when a type it is built from does', () => {
    const write = (file: string, text: string) => writeFileSync(join(root, 'src/domain', file), text);
    const base = (type: string) => write('base.ts', `export type Shared = ${type};\n`);
    const globals = (name: string) =>
      write('globals.ts', `import type { Shared } from './base.ts';\n\ndeclare global {\n  var ${name}: Shared;\n}\n`);
    base('string');
    globals('shared');
    write('reader.ts', 'export const seen = () => shared;\n');
    write('importer.ts', "import { seen } from './reader.ts';\n\nexport const again = seen();\n");
    const added = ['base', 'globals', 'importer', 'reader'].map((name) => `src/domain/${name}.ts`);
    const everyFileNow = [...everyFile, ...added].sort();
    assert.deepEqual(
      reanalyzedAfter(() => base('number')),
      added,
    );
    assert.deepEqual(
      reanalyzedAfter(() => globals('renamed')),
      everyFileNow,
    );
    assert.deepEqual(
      reanalyzedAfter(() => appendFileSync(join(root, 'src/domain/globals.ts'), 'const inside = 1;\n')),
      ['src/domain/globals.ts'],
    );
  });

  it('reanalyzes every file when a compiler option changes in a config the tsconfig extends', () => {
    const base = (strict: boolean) =>
      writeFileSync(join(root, 'tsconfig.base.json'), JSON.stringify({ compilerOptions: { strict } }));
    base(true);
    const tsconfig = {
      extends: './tsconfig.base.json',
      compilerOptions: { module: 'nodenext', noEmit: true, allowImportingTsExtensions: true },
      include: ['src'],
    };
    writeFileSync(join(root, 'tsconfig.json'), JSON.stringify(tsconfig));
    assert.deepEqual(
      reanalyzedAfter(() => base(false)),
      everyFile,
    );
  });

  it('reanalyzes every file when a package the program reads changes', () => {
    const types = join(root, 'node_modules/@types/extra');
    mkdirSync(types, { recursive: true });
    writeFileSync(join(types, 'index.d.ts'), 'declare const extra: number;\n');
    const tsconfig = {
      compilerOptions: { module: 'nodenext', types: ['extra'], noEmit: true, allowImportingTsExtensions: true },
      include: ['src'],
    };
    writeFileSync(join(root, 'tsconfig.json'), JSON.stringify(tsconfig));
    assert.deepEqual(
      reanalyzedAfter(() => writeFileSync(join(types, 'index.d.ts'), 'declare const extra: boolean;\n')),
      everyFile,
    );
  });
});
