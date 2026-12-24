Rule: an import of a file its module keeps private, or of a module outside reach, is reported with the fix.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    domain: { dir: src/domain, exposes: { files: [order.ts] } }
    db: { dir: src/db, dependencies: [domain] }
    api: { dir: src/api, dependencies: [domain], exposes: [] }
```

```ts src/domain/order.ts
export const order = (id: string) => ({ id });
```

```ts src/domain/pricing.ts
export const price = (id: string) => id.length;
```

```ts src/db/orders.ts
import { order } from '../domain/order.ts';
export const save = (id: string) => order(id);
```

```ts src/api/orders.ts
import { price } from '../domain/pricing.ts';
import { save } from '../db/orders.ts';
export const handle = (id: string) => [price(id), save(id)];
```

```sh
warp check
```

```text stdout
src/api/orders.ts:1 [import-outside-reach] src/api/orders.ts (project.api src/api) imports src/domain/pricing.ts (project.domain src/domain), which src/domain keeps private (it exposes { files: [order.ts] }). Import what src/domain exposes instead. Or, if src/domain/pricing.ts should be public, add 'pricing.ts' to the files of project.domain.exposes (warp.yaml:5).
src/api/orders.ts:2 [import-outside-reach] src/api/orders.ts (project.api src/api) imports src/db/orders.ts (project.db src/db), which is outside api's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add db to project.api.dependencies (warp.yaml:7). (+1 more in reach)
warp.yaml:7 [dead-config] project.api.dependencies names domain, but nothing in src/api imports through it. Remove it.

By rule and module:
  import-outside-reach  src/api    2
  dead-config           warp.yaml  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md
- dead-config: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/dead-config/README.md

3 findings
```
