Rule: a files module's tests sit beside it and open it with of, and other test code names them as any test module.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
  modules:
    help: { files: 'src/help/*.ts', exposes: [] }
  test:
    modules:
      helpTests: { files: 'src/help/*.test.ts', of: [help] }
      e2e: { dir: src/e2e, dependencies: [helpTests] }
```

```ts src/help/h.ts
export const h = 1;
```

```ts src/help/h.test.ts
import { h } from './h.ts';

export const seed = h;
```

```ts src/e2e/flow.test.ts
import { seed } from '../help/h.test.ts';

export const flow = seed;
```

```sh
warp check
```

```text stdout
No findings.
```
