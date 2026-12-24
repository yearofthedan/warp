Rule: a package import from inside a fence names each fence that keeps the package out, as well as the module's own dependencies.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    adapters:
      dir: src/adapters
      exposes: []
      dependencies: [npm:pg]
      modules:
        db: { dir: db, dependencies: [npm:pg], exposes: [] }
        queue: { dir: queue, exposes: [] }
```

```ts src/adapters/db/db.ts
import { Pool } from 'pg';
export const pool = new Pool();
```

```ts src/adapters/queue/queue.ts
import { Queue } from 'bullmq';
export const queue = new Queue('jobs');
```

```sh
warp check
```

```text stdout
src/adapters/queue/queue.ts:1 [package-outside-reach] src/adapters/queue/queue.ts (project.adapters.queue src/adapters/queue) imports bullmq, a package outside queue's reach. Move the code that needs it into a module that may import it. If the dependency is intended, add npm:bullmq to project.adapters.dependencies (warp.yaml:8) and project.adapters.queue.dependencies (warp.yaml:11).

By rule and module:
  package-outside-reach  src/adapters/queue  1

Rule docs:
- package-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/package-outside-reach/README.md

1 finding
```
