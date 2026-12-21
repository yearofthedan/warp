import { describe, expect, it } from 'vite-plus/test';
import { compare, failed, type Run } from './_compare.ts';

const finding = (key: string, value = 1) => ({ rule: key.split(':')[0], key, value });
const run = (findings: Run['findings'], modules: Run['modules'] = []): Run => ({ findings, modules });
const module = (id: string, files: string[], more: Partial<Run['modules'][number]> = {}) => ({
  id,
  files,
  looseFiles: [],
  ...more,
});

describe('compare', () => {
  it('says so when nothing differs', () => {
    const same = run([finding('module-size:src/a')], [module('src/a', ['src/a/a.ts'])]);
    const { differs, summary } = compare(same, same, 'main');
    expect(differs).toBe(false);
    expect(summary).toBe(
      'This change alters no finding and moves no file, over the source at main, which gives 1 finding in 1 file.',
    );
  });

  it('lists findings added, removed, and changed in value either way', () => {
    const base = run([finding('a:gone', 2), finding('a:up', 1), finding('a:down', 5), finding('a:same', 3)]);
    const head = run([finding('a:new', 4), finding('a:up', 2), finding('a:down', 4), finding('a:same', 3)]);
    const { differs, summary, report } = compare(base, head, 'main');
    expect(differs).toBe(true);
    expect(summary).toContain('adds 1 finding, removes 1, changes the value of 2 and moves 0 files');
    expect(report).toContain('### Findings added\n\n```diff\n+ a:new (4)\n```');
    expect(report).toContain('### Findings removed\n\n```diff\n- a:gone (2)\n```');
    expect(report).toContain('### Values changed\n\n```diff\n! a:down (5 → 4)\n! a:up (1 → 2)\n```');
    expect(report).not.toContain('a:same');
    expect(report).not.toContain('### Files moved');
  });

  it('lists each file whose module differs, or that turned loose, turned to test code or went unread', () => {
    const base = run([], [module('a', ['moved.ts', 'loose.ts', 'test.ts', 'unread.ts', 'same.ts'])]);
    const head = run(
      [],
      [module('a', ['loose.ts', 'same.ts'], { looseFiles: ['loose.ts'] }), module('b', ['moved.ts'])].concat(
        module('a', ['test.ts'], { test: true }),
      ),
    );
    const { report, summary } = compare(base, head, 'main');
    expect(summary).toContain('moves 4 files');
    expect(report).toContain(
      '### Files moved\n\n```diff\n! loose.ts (a → a (loose))\n! moved.ts (a → b)\n! test.ts (a → a (test))\n! unread.ts (a → not read)\n```',
    );
  });

  it('keeps a finding named after code with line breaks on one line', () => {
    expect(compare(run([]), run([finding('a:x\n```\ny')]), 'main').report).toContain('\n+ a:x ``` y (1)\n');
  });
});

describe('failed', () => {
  it("reports what stopped this change's warp", () => {
    const { differs, report } = failed('warp config: broken\n', 'main');
    expect(differs).toBe(true);
    expect(report).toContain('nothing was compared');
    expect(report).toContain('```text\nwarp config: broken\n```');
  });
});
