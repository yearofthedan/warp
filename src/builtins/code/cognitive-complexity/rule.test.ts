import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import type { FileFacts, FunctionFacts } from '../../../domain/facts/facts.ts';
import { cognitiveComplexity } from './rule.ts';

const increments = [
  { line: 2, amount: 1, reason: 'if' },
  { line: 3, amount: 2, reason: 'for' },
  { line: 4, amount: 3, reason: 'if' },
];

const fn = (name: string, line: number, total?: number): FunctionFacts => ({
  name,
  line,
  endLine: line + 10,
  lines: 11,
  statements: { members: [], links: [] },
  ...(total === undefined ? {} : { complexity: { total, increments } }),
});

const facts = (...functions: FunctionFacts[]): FileFacts => ({
  path: 'src/grade.ts',
  lines: 40,
  imports: [],
  externals: [],
  unresolved: [],
  members: { members: [], links: [] },
  functions,
  classes: [],
  chains: [],
  joins: [],
  exports: [],
  mentions: [],
});

const check = (...functions: FunctionFacts[]) =>
  cognitiveComplexity.check({ file: facts(...functions), options: { max: 6 } });

describe('cognitive-complexity', () => {
  it('reports a function over its limit, asking for its separate ideas to be named', () => {
    assert.deepEqual(check(fn('grade', 1, 7)), [
      {
        rule: 'cognitive-complexity',
        key: 'cognitive-complexity:src/grade.ts:grade',
        file: 'src/grade.ts',
        line: 1,
        value: 7,
        limit: 6,
        message:
          'Function grade in src/grade.ts:1 has cognitive complexity 7 (limit 6). ' +
          'Find the separate ideas it holds and give each a function named for what it decides. ' +
          'Moving code out only to lower the score hides the problem.',
        details: { increments },
      },
    ]);
  });

  it('passes a function at its limit, and one with no measure', () => {
    assert.deepEqual(check(fn('grade', 1, 6), fn('rank', 20)), []);
  });
});
