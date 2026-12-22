import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { exposesOf } from './exposesOf.ts';

describe('exposesOf', () => {
  it('opens a module that writes no exposes, and keeps what one writes', () => {
    assert.deepEqual(exposesOf({}), { kind: 'all' });
    assert.deepEqual(exposesOf({ exposes: { kind: 'none' } }), { kind: 'none' });
  });

  it('leaves a production module open beside its test surfaces, which are all a test module offers', () => {
    assert.deepEqual(exposesOf({ testExposes: { driver: [] } }), { kind: 'all' });
    assert.deepEqual(exposesOf({ test: true, testExposes: { driver: [] } }), { kind: 'none' });
  });
});
