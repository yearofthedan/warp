Rule: an import from inside a fence of a module the fence keeps out names both edits: the fence's dependencies and the importer's.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    domain: { dir: src/domain }
    log: { dir: src/log }
    adapters:
      dir: src/adapters
      exposes: []
      dependencies: [log]
      modules:
        db: { dir: db, dependencies: [log], exposes: [] }
```

```ts src/domain/order.ts
export const order = 1;
```

```ts src/log/log.ts
export const log = (): void => {};
```

```ts src/adapters/db/db.ts
import { log } from '../../log/log.ts';
import { order } from '../../domain/order.ts';
export const save = (): number => (log(), order);
```

```sh
warp check
```

```text stdout
src/adapters/db/db.ts:2 [import-outside-reach] src/adapters/db/db.ts (project.adapters.db src/adapters/db) imports src/domain/order.ts (project.domain src/domain), which is outside db's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add domain to project.adapters.dependencies (warp.yaml:10) and add domain to project.adapters.db.dependencies (warp.yaml:12). (+1 more in reach)

By rule and module:
  import-outside-reach  src/adapters/db  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

1 finding
```
