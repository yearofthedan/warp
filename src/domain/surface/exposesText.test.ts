import assert from 'node:assert/strict';
import { it } from 'vite-plus/test';
import { exposesText } from './exposesText.ts';

it('says what a module exposes, as a message shows it', () => {
  assert.equal(exposesText({ kind: 'all' }), 'all its files');
  assert.equal(exposesText({ kind: 'none' }), 'nothing');
  assert.equal(exposesText({ kind: 'files', patterns: ['a.ts', 'b.ts'] }), '{ files: [a.ts, b.ts] }');
  assert.equal(exposesText({ kind: 'surfaces', surfaces: { render: [], driver: [] } }), 'render, driver');
});
