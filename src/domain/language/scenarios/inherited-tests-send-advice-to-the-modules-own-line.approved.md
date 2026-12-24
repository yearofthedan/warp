Rule: an inherited test module opens each folder module to its own tests, and when a test imports more, the advice names that module's line and leaves the inherited one as it is.

```yaml warp.yaml
project:
  ruleset: [warp:boundaries]
  modules:
    domain: { dir: src/domain }
    billing: { dir: src/billing, dependencies: [domain], test: { modules: { unit: { dependencies: [db] } } } }
    db: { dir: src/db, dependencies: [domain], public: true }
    main: { files: src/main.ts, dependencies: [billing], public: true }
  test:
    modules:
      unit: { inherited: true, files: '**/*.test.ts', of: [self], dependencies: [clock] }
      clock: { files: test/clock.ts }
```

```ts test/clock.ts
export const now = (): number => 0;
```

```ts src/domain/order.ts
export const total = (price: number): number => price;
```

```ts src/domain/order.test.ts
import { now } from '../../test/clock.ts';
import { save } from '../db/db.ts';
import { total } from './order.ts';

export const saved = save(total(now()));
```

```ts src/db/db.ts
import { total } from '../domain/order.ts';

export const save = (price: number): number => total(price);
```

```ts src/billing/invoice.ts
import { total } from '../domain/order.ts';

export const invoice = (price: number): number => total(price);
```

```ts src/billing/invoice.test.ts
import { save } from '../db/db.ts';
import { invoice } from './invoice.ts';

export const saved = save(invoice(1));
```

```ts src/main.ts
import { invoice } from './billing/invoice.ts';

export const run = (): number => invoice(1);
```

```sh
warp check
```

```text stdout
src/domain/order.test.ts:2 [import-outside-reach] src/domain/order.test.ts (test module unit of project.domain src/domain) imports src/db/db.ts (project.db src/db), which is outside unit's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add db to project.domain.unit.dependencies (warp.yaml:4). (+2 more in reach)

By rule and module:
  import-outside-reach  src/domain:unit  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

1 finding
```
