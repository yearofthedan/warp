import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { commentsIn, judge, syntaxOf } from './_comments.ts';

const verdictOn = (path: string, text: string) => {
  const syntax = syntaxOf(path);
  assert.ok(syntax);
  return commentsIn(text, syntax).map((comment) => judge(path, comment));
};

describe('syntaxOf', () => {
  it('knows each kind of file warp keeps', () => {
    assert.equal(syntaxOf('src/a.ts'), 'script');
    assert.equal(syntaxOf('tsconfig.json'), 'script');
    assert.equal(syntaxOf('.github/workflows/ci.yml'), 'hash');
    assert.equal(syntaxOf('scripts/check'), 'hash');
    assert.equal(syntaxOf('.vite-hooks/pre-commit'), 'hash');
    assert.equal(syntaxOf('.gitignore'), 'hash');
    assert.equal(syntaxOf('docs/a.md'), 'markdown');
    assert.equal(syntaxOf('logo.svg'), 'markup');
    assert.equal(syntaxOf('LICENSE'), 'none');
  });

  it('leaves a file it does not know unclaimed, so the gate can refuse it', () => {
    assert.equal(syntaxOf('assets/thing.toml'), undefined);
    assert.equal(syntaxOf('notes'), undefined);
  });
});

describe('commentsIn', () => {
  it('joins line comments on consecutive lines into one comment', () => {
    const comments = commentsIn('const a = 1;\n// one\n// two\nconst b = 2; // three\n', 'script');
    assert.deepEqual(comments, [
      { line: 2, lines: ['one', 'two'] },
      { line: 4, lines: ['three'] },
    ]);
  });

  it('reads block comments line by line', () => {
    assert.deepEqual(commentsIn('/**\n * one\n * two\n */\n', 'script'), [
      { line: 1, lines: ['', 'one', 'two', ''], block: true },
    ]);
  });

  it('skips comment markers inside strings, templates and regular expressions', () => {
    const text = "const a = '// no';\nconst b = `/* ${a} */`;\nconst c = /\\/\\/ no/;\nconst d = 4 / 2 / 1;\n";
    assert.deepEqual(commentsIn(text, 'script'), []);
  });

  it('reads hash comments outside quotes, past a shebang', () => {
    const text = '#!/bin/sh\necho \'# no\' "# no" ${#x}\n# one\n# two\nrun: ls # three\n';
    assert.deepEqual(commentsIn(text, 'hash'), [
      { line: 3, lines: ['one', 'two'] },
      { line: 5, lines: ['three'] },
    ]);
  });

  it('reads HTML comments in markdown outside its code fences', () => {
    const text = '<!-- one -->\n```html\n<!-- example -->\n```\n';
    assert.deepEqual(commentsIn(text, 'markdown'), [{ line: 1, lines: ['one'], block: true }]);
  });
});

describe('judge', () => {
  const simplified = (ending: string) => `// simplified: x; upgrade when ${ending}\n`;

  it('passes either kind with an ending that names something checkable', () => {
    for (const ending of ['#12 closes', 'yearofthedan/warp#3 merges', 'https://x.dev/y ships', 'a@1.7.0 is out']) {
      assert.deepEqual(verdictOn('a.ts', simplified(ending)), [undefined]);
    }
    assert.deepEqual(verdictOn('a.ts', '// workaround: x; remove when 2027-01-01 passes\n'), [undefined]);
  });

  it('passes a directive beside the comment that explains it', () => {
    assert.deepEqual(verdictOn('a.ts', `${simplified('#1 closes')}// @ts-expect-error\n`), [undefined]);
  });

  it('refuses a comment of neither kind, including a lone directive', () => {
    const [bare, directive] = verdictOn('a.ts', '// a note\nconst a = 1;\n// oxlint-disable-next-line no-x\n');
    assert.deepEqual(bare?.problems, ['must start with simplified: or workaround:, not "a note"']);
    assert.deepEqual(directive?.problems, [
      'must start with simplified: or workaround:, not "oxlint-disable-next-line no-x"',
    ]);
  });

  it("refuses a comment with no ending, or with the other kind's", () => {
    for (const text of [
      '// simplified: x\n',
      '// simplified: x; remove when #1 closes\n',
      '// simplified: ; upgrade when #1\n',
    ]) {
      const [verdict] = verdictOn('a.ts', text);
      assert.deepEqual(verdict?.problems, ['must read "simplified: <what>; upgrade when <check>"'], text);
    }
  });

  it('refuses a second line on a line comment', () => {
    const [verdict] = verdictOn('a.ts', `${simplified('#1 closes')}// and more besides\n`);
    assert.deepEqual(verdict?.problems, [
      'runs onto a second line; use one line or a block comment: "and more besides"',
    ]);
  });

  it('reads a block comment across its lines', () => {
    assert.deepEqual(verdictOn('a.ts', '/* simplified: x;\n   upgrade when #1 closes */\n'), [undefined]);
  });

  it('refuses an ending that names no end', () => {
    for (const ending of ['never', 'n/a', 'TBD', 'forever', 'if one is ever used', 'needed', 'later', '-']) {
      const [verdict] = verdictOn('a.ts', simplified(ending));
      assert.deepEqual(verdict?.problems, [`the ending names no point it ends: "${ending}"`], ending);
    }
  });

  it('flags a free-text ending for review without failing', () => {
    assert.deepEqual(verdictOn('a.ts', simplified('Vite+ bundles TypeScript 7.1')), [
      { line: 1, problems: [], review: 'Vite+ bundles TypeScript 7.1' },
    ]);
  });

  it('refuses a limit past the length cap', () => {
    const [verdict] = verdictOn('a.ts', `// simplified: ${'x'.repeat(121)}; upgrade when #1 closes\n`);
    assert.deepEqual(verdict?.problems, ['simplified: runs past 120 characters']);
  });

  it("passes the markers tools read: ./do's help line and a pinned action's version", () => {
    assert.deepEqual(verdictOn('scripts/check', '#!/bin/sh\n# help: Run it.\n'), [undefined]);
    assert.deepEqual(verdictOn('.github/workflows/ci.yml', 'uses: a/b@0123 # v7.0.1\n'), [undefined]);
    assert.notEqual(verdictOn('src/a.ts', '// help: Run it.\n')[0], undefined);
  });
});
