Rule: test code reaches what it names, and opens the module that declares it only with of: [self].

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    domain: { dir: src/domain }
    application: { dir: src/application, dependencies: [domain] }
    orders: { dir: src/orders, dependencies: [application], test: { modules: { tests: { files: '*.test.ts' } } }, exposes: [] }
  test:
    modules:
      drivers: { dir: src/test-helpers/drivers }
      runner: { dir: src/test-helpers/runner, dependencies: [drivers, domain] }
```

```ts src/domain/order.ts
export const order = { id: 'a1' };
```

```ts src/application/place.ts
import { order } from '../domain/order.ts';

export const place = () => order;
```

```ts src/orders/orders.ts
import { place } from '../application/place.ts';

export const orders = () => [place()];
```

```ts src/orders/orders.test.ts
import { orders } from './orders.ts';

export const listed = orders();
```

```ts src/test-helpers/drivers/driver.ts
export const click = (id: string): string => id;
```

```ts src/test-helpers/runner/steps.ts
import { order } from '../../domain/order.ts';
import { place } from '../../application/place.ts';
import { click } from '../drivers/driver.ts';

export const step = () => click(order.id) && place();
```

```sh
warp check
```

```text stdout
src/orders/orders.test.ts:1 [import-outside-reach] src/orders/orders.test.ts (test module tests of project.orders src/orders) imports src/orders/orders.ts (project.orders src/orders), which is above src/orders. To test it from here, add self to project.orders.tests.of.
src/test-helpers/runner/steps.ts:2 [import-outside-reach] src/test-helpers/runner/steps.ts (project.runner src/test-helpers/runner) imports src/application/place.ts (project.application src/application), which is outside runner's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add application to project.runner.dependencies (warp.yaml:11). (+2 more in reach)

By rule and module:
  import-outside-reach  src/orders:tests         1
  import-outside-reach  src/test-helpers/runner  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

2 findings
```
