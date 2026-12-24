Rule: `import()`, `require()` and `import x = require()` with a literal specifier are judged like a static import; a computed specifier is not followed.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    domain: { dir: src/domain }
    db: { dir: src/db }
    api: { dir: src/api, dependencies: [domain], exposes: [] }
```

```ts src/domain/order.ts
export const order = (id: string) => ({ id });
```

```ts src/db/orders.ts
export const save = (id: string) => id;
```

```ts src/db/audit.ts
export const audit = (id: string) => id;
```

```ts src/db/schema.ts
export const migrate = (id: string) => id;
```

```ts src/api/orders.ts
import db = require('../db/orders.ts');

declare const require: (id: string) => { audit: (id: string) => string };

export const handle = async (id: string) => {
  const { order } = await import('../domain/order.ts');
  const { migrate } = await import(`../db/schema.ts`);
  const { audit } = require('../db/audit.ts');
  return [order(id), migrate(id), audit(id), db.save(id)];
};

export const plugin = (name: string) => import(`../db/${name}.ts`);
```

```sh
warp check
```

```text stdout
src/api/orders.ts:1 [import-outside-reach] src/api/orders.ts (project.api src/api) imports src/db/orders.ts (project.db src/db), which is outside api's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add db to project.api.dependencies (warp.yaml:7). (+1 more in reach)
src/api/orders.ts:7 [import-outside-reach] src/api/orders.ts (project.api src/api) imports src/db/schema.ts (project.db src/db), which is outside api's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add db to project.api.dependencies (warp.yaml:7). (+1 more in reach)
src/api/orders.ts:8 [import-outside-reach] src/api/orders.ts (project.api src/api) imports src/db/audit.ts (project.db src/db), which is outside api's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add db to project.api.dependencies (warp.yaml:7). (+1 more in reach)

By rule and module:
  import-outside-reach  src/api  3

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

3 findings
```
