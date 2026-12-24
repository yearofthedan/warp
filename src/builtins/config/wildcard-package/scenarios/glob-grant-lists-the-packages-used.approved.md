Rule: a bare npm:* or node:* in production dependencies is reported with the packages imported through it; a scoped glob and test grants pass.

```yaml warp.yaml
project:
  ruleset: [warp:boundaries]
  modules:
    store: { dir: src/store, dependencies: ['node:*'], exposes: [] }
    aws: { dir: src/aws, dependencies: ['npm:@aws-sdk/*'], exposes: [] }
  test:
    provides: { testing: ['npm:*'] }
    modules:
      tests: { files: 'src/**/*.test.ts', dependencies: [testing, 'node:*'] }
```

```ts src/store/disk.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
export const read = (dir: string) => readFileSync(join(dir, 'data.json'), 'utf8');
```

```ts src/store/disk.test.ts
import { tmpdir } from 'node:os';
export const probe = () => tmpdir();
```

```ts src/aws/client.ts
import { S3Client } from '@aws-sdk/client-s3';
export const client = () => new S3Client({});
```

```sh
warp check
```

```text stdout
warp.yaml:4 [wildcard-package] project.store.dependencies names node:*, which grants any Node.js built-in. Name the ones its files import instead: node:fs, node:path.

By rule and module:
  wildcard-package  warp.yaml  1

Rule docs:
- wildcard-package: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/wildcard-package/README.md

1 finding
```
