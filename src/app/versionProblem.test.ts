import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { versionProblem } from './versionProblem.ts';

const stops = (running: string, version: string) =>
  versionProblem(running, { file: 'package.json', version }) !== undefined;

describe('versionProblem', () => {
  it('names both versions, the file that asks, and what to do', () => {
    assert.equal(
      versionProblem('0.11.1', { file: '../package.json', version: '0.12.1' }),
      "warp 0.11.1 is running, but ../package.json asks for 0.12.1. Run your package manager's install, then run the project's own warp, for example `pnpm exec warp` or `npx warp`.",
    );
  });

  it('stops on any version other than the pinned one', () => {
    assert.equal(stops('0.12.1', '0.12.1'), false);
    assert.equal(stops('0.13.0-beta.1', '0.13.0-beta.1'), false);
    assert.ok(stops('10.20.31', '10.20.30'));
    assert.ok(stops('0.13.0-beta.1', '0.13.0-beta.2'));
    for (const running of ['0.12.0', '0.12.2', '0.12.10', '0.12.1-beta.1'])
      assert.ok(stops(running, '0.12.1'), running);
  });

  it.each([
    ['^1.2.3', ['1.2.3', '1.2.4', '1.3.0'], ['1.2.2', '1.1.9', '2.2.3', '0.2.3']],
    ['^0.12.1', ['0.12.1', '0.12.10'], ['0.12.0', '0.11.9', '0.13.1', '1.12.1']],
    ['^0.0.3', ['0.0.3'], ['0.0.2', '0.0.4']],
    ['^10.20.30', ['10.20.30', '10.21.0'], ['10.20.29', '11.0.0']],
    ['~1.2.3', ['1.2.3', '1.2.4'], ['1.2.2', '1.3.3', '2.2.3']],
  ])('stops on a version outside %s', (range, inside, outside) => {
    assert.deepEqual(
      [...inside, ...outside].filter((running) => stops(running, range)),
      outside,
    );
  });

  it.each([
    'catalog:',
    'workspace:*',
    'workspace:^0.11.0',
    'link:../warp',
    'file:../warp-0.11.0.tgz',
    'npm:@someone/warp@0.11.0',
    'latest',
    '*',
    '0.11.x',
    '>=0.11.0 <0.12.0',
    '0.11.0 || 0.10.0',
    '^0.11.0 || ^0.10.0',
    '^0.11.0-beta.1',
  ])('lets %s run, as warp does not compare that form', (version) => {
    assert.equal(stops('0.12.1', version), false);
  });

  it('lets a prerelease run under a range', () => {
    assert.equal(stops('0.13.0-beta.1', '^0.12.1'), false);
  });

  it('lets warp run when no package.json asks for it', () => {
    assert.equal(versionProblem('0.12.1', undefined), undefined);
  });
});
