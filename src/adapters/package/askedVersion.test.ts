import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { askedVersion } from './askedVersion.ts';

const warp = '@yearofthedan/warp';

const asked = (start: string, files: Record<string, unknown>) =>
  askedVersion(start, (path) => (path in files ? JSON.stringify(files[path]) : undefined));

describe('askedVersion', () => {
  it('reads warp from dependencies or devDependencies', () => {
    for (const group of ['dependencies', 'devDependencies'])
      assert.deepEqual(asked('/repo', { '/repo/package.json': { [group]: { [warp]: '0.12.1' } } }), {
        file: '/repo/package.json',
        version: '0.12.1',
      });
  });

  it('takes the nearest package.json that lists warp, passing those that do not', () => {
    const files = {
      '/repo/package.json': { devDependencies: { [warp]: '0.12.1' } },
      '/repo/packages/a/package.json': { devDependencies: { [warp]: '0.11.0' } },
      '/repo/packages/b/package.json': { name: 'b', devDependencies: { vitest: '4.0.0' } },
    };
    assert.equal(asked('/repo/packages/a', files)?.version, '0.11.0');
    assert.deepEqual(asked('/repo/packages/b', files), { file: '/repo/package.json', version: '0.12.1' });
  });

  it('finds nothing when no package.json lists warp', () => {
    assert.equal(asked('/repo/src', { '/repo/package.json': { name: warp, version: '0.12.1' } }), undefined);
  });

  it('passes a package.json it cannot parse', () => {
    assert.equal(
      askedVersion('/repo', (path) => (path === '/repo/package.json' ? '{' : undefined)),
      undefined,
    );
  });
});
