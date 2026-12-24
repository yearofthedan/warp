import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'vite-plus/test';
import { typescriptAnalyzer } from './adapters/typescript/project.ts';
import type { CachedFacts } from './app/ports.ts';
import { projectFacts } from './app/projectFacts.ts';

const root = join(import.meta.dirname, '../fixtures/random-edits');
const rounds = 40;

let state = 1;
const random = () => (state = (state * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
const pick = <T>(from: readonly T[]): T => from[Math.floor(random() * from.length)]!;

const swappable = {
  call: /[\w.]+\(\)/g,
  name: /\b[a-z]\w*\b/g,
  member: /(?<=\.)\w+/g,
  result: /(?<==> |return )[^\n;{]+/g,
  statement: /^ *[\w.]+[ (][^\n{}]*;$/gm,
};
const typeOfVariable = /(?<=const \w+): [^=]+(?= =)/g;

const randomEdit = (text: string): string => {
  const typed = [...text.matchAll(typeOfVariable)];
  if (typed.length > 0 && random() < 0.2) return text.replace(pick(typed)[0], '');
  const alike = pick(
    Object.values(swappable)
      .map((pattern) => [...text.matchAll(pattern)])
      .filter((found) => found.length > 0),
  );
  const { 0: replaced, index } = pick(alike);
  return text.slice(0, index) + pick(alike)[0] + text.slice(index + replaced.length);
};

const facts = (texts: ReadonlyMap<string, string>, saved?: CachedFacts) => {
  let written: CachedFacts | undefined;
  const files = new Map([...texts].map(([file, text]) => [join(root, file), text]));
  const overlay = { files, removed: new Set<string>(), folders: new Set<string>() };
  const found = projectFacts(() => typescriptAnalyzer().open(root, ['tsconfig.json'], overlay), {
    read: () => saved,
    write: (cached) => (written = cached),
  });
  return { found, saved: written! };
};

it('gives the same facts as an uncached analysis after random edits', { timeout: 120_000 }, () => {
  const edited = readdirSync(join(root, 'src')).filter((name) => !/(orders|Use)\.ts$/.test(name));
  const texts = edited.map((name) => [join('src', name), readFileSync(join(root, 'src', name), 'utf8')] as const);
  const { saved } = facts(new Map());
  for (let round = 0; round < rounds; round++) {
    const edits = new Map(texts.map(([file, text]) => [file, randomEdit(text)]));
    const expected = facts(edits).found;
    facts(edits, saved).found.forEach((file, index) => {
      const imported = edits.get(file.path.replace('Use.ts', '.ts'));
      assert.deepEqual(
        file,
        expected[index],
        `round ${round}: ${file.path} is out of date after an edit to\n${imported}`,
      );
    });
  }
});
