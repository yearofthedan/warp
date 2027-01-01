import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { problemWith } from './_lint-comments.ts';

describe('problemWith', () => {
  it('passes either form with its ending', () => {
    assert.equal(problemWith(' simplified: one repo; upgrade when there are two'), undefined);
    assert.equal(problemWith(' workaround: tmux 3.5a exits 1; remove when #1 closes'), undefined);
  });

  it('reads a block comment across its lines', () => {
    assert.equal(problemWith('*\n * simplified: one repo;\n * upgrade when there are two.\n '), undefined);
  });

  it('passes a directive', () => {
    for (const text of [
      ' @ts-expect-error the type is wrong',
      ' oxlint-disable-next-line no-x',
      '/ <reference types="node" />',
    ]) {
      assert.equal(problemWith(text), undefined, text);
    }
  });

  it("refuses any other comment, including one with no ending or with the other form's ending", () => {
    for (const text of [
      ' a note',
      ' simplified: one repo',
      ' simplified: one repo; remove when there are two',
      ' simplified: ; upgrade when there are two',
      ' workaround: x; remove when .',
    ]) {
      assert.equal(problemWith(text), 'form', text);
    }
  });

  it('refuses an ending that names no point', () => {
    for (const ending of ['never', 'n/a', 'TBD', 'forever', 'if one is ever used', 'needed', 'later.', '-']) {
      assert.equal(problemWith(` simplified: x; upgrade when ${ending}`), 'vague', ending);
    }
  });
});
