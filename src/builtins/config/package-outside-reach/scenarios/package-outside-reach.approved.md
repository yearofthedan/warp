Rule: an import of a package the module's dependencies do not name is reported.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    domain: { dir: src/domain }
    adapters: { dir: src/adapters, dependencies: [domain, npm:pg], exposes: [] }
```

```ts src/domain/order.ts
import { Pool } from 'pg';
export const pool = new Pool();
```

```ts src/adapters/db.ts
import { Pool } from 'pg';
import { pool } from '../domain/order.ts';
export const pools = [pool, new Pool()];
```

```sh
warp check
```

```text stdout
src/domain/order.ts:1 [package-outside-reach] src/domain/order.ts (project.domain src/domain) imports pg, a package outside domain's reach. Move the code that needs it into a module that may import it. If the dependency is intended, add npm:pg to project.domain.dependencies (warp.yaml:5).

By rule and module:
  package-outside-reach  src/domain  1

Rule docs:
- package-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/package-outside-reach/README.md

1 finding
```
