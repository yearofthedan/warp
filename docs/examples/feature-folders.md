# One folder per feature

**Audience:** anyone writing a config for a codebase that keeps each feature in its own folder.
**Purpose:** a worked config where each feature is reached only through its entry, and the finding it gives when one
feature reaches into another.

```text
src/
├── api.ts                          the HTTP client every feature calls
├── features/
│   ├── index.ts                    lists the features
│   ├── format.ts                   helpers more than one feature uses
│   ├── orders/
│   │   ├── feature.ts              the orders feature's entry
│   │   ├── orderRow.ts             how orders shows one order
│   │   └── orderRow.test.ts        tests it
│   ├── invoices/feature.ts
│   └── refunds/feature.ts
└── main.ts                         starts the app with the listed features
```

`features` holds three kinds of module:

- `feature` is every folder, `dir: '*'`, each one an instance of the `feature` archetype, written under `features`.
  Its `entry`, `feature.ts`,
  is its one way in, so the rest of the folder is the feature's own business. A feature reaches `helpers` and `api`,
  and no other feature.
- `helpers` is the loose files beside the folders. They are independent helpers meant for every feature, so they
  take the `warp:toolkit` role.
- `list` is `index.ts`, which imports every feature's entry to put them together, so it takes the `warp:wiring` role.

Every feature calls `get` from `api` on purpose: that is what `api` is for. `export-spread` would report `get` used by
three of `features`' children, so `features` ignores `api` for that rule alone, and still counts every other module
its features share.

```yaml warp.yaml
root:
  modules:
    api: { files: src/api.ts, exposes: all }
    features:
      dir: src/features
      exposes: [list]
      ruleset: { rules: { export-spread: { ignore: [api] } } }
      archetypes:
        feature:
          entry: feature.ts
          test:
            requires: [testing]
            modules: { tests: { files: '*.test.ts', of: [self], dependencies: [testing] } }
      modules:
        list: { files: index.ts, dependencies: [feature], exposes: all, ruleset: [warp:wiring] }
        helpers: { files: '*.ts', exposes: all, ruleset: [warp:toolkit] }
        feature: { dir: '*', archetype: feature, dependencies: [helpers, api], test: { dependencies: [testing] } }
    main: { files: src/main.ts, dependencies: [features] }
  test:
    provides: { testing: [npm:vitest] }
    ruleset: [warp:test]
  ruleset: [warp:boundaries, warp:cohesion, warp:coupling]
```

```ts src/api.ts
export const get = async (path: string): Promise<unknown[]> => (await fetch(path)).json();
```

```ts src/features/format.ts
export const money = (cents: number): string => `$${(cents / 100).toFixed(2)}`;
```

```ts src/features/orders/orderRow.ts
import { money } from '../format.ts';

export const orderRow = (order: { id: string; cents: number }): string => `${order.id} ${money(order.cents)}`;
```

```ts src/features/orders/orderRow.test.ts
import { expect, it } from 'vitest';
import { orderRow } from './orderRow.ts';

it('shows the id and the amount', () => {
  expect(orderRow({ id: 'a1', cents: 1250 })).toBe('a1 $12.50');
});
```

```ts src/features/orders/feature.ts
import { get } from '../../api.ts';
import { orderRow } from './orderRow.ts';

export const orders = { path: '/orders', load: async () => (await get('/orders')).map((order) => orderRow(order as never)) };
```

```ts src/features/invoices/feature.ts
import { get } from '../../api.ts';
import { money } from '../format.ts';

export const invoices = { path: '/invoices', load: async () => (await get('/invoices')).map(() => money(0)) };
```

The refunds feature shows each refund the way orders shows an order, so it takes `orderRow` from inside `orders`:

```ts src/features/refunds/feature.ts
import { get } from '../../api.ts';
import { orderRow } from '../orders/orderRow.ts';

export const refunds = { path: '/refunds', load: async () => (await get('/refunds')).map((refund) => orderRow(refund as never)) };
```

```ts src/features/index.ts
import { invoices } from './invoices/feature.ts';
import { orders } from './orders/feature.ts';
import { refunds } from './refunds/feature.ts';

export const features = [orders, invoices, refunds];
```

```ts src/main.ts
import { features } from './features/index.ts';

export const routes = features.map((feature) => feature.path);
```

Features reach no other feature, so `refunds` reaching `orderRow.ts` is a finding. The fix is in the code, as [fixing
findings](../fixing-findings.md#decide-is-the-dependency-intended) describes: a row that both features show is shared,
so `orderRow` moves into `helpers` beside `money`, and each feature imports it from there.

```sh
warp check
```

```text stdout
src/features/refunds/feature.ts:2 [import-outside-reach] src/features/refunds/feature.ts (feature src/features/refunds) imports src/features/orders/orderRow.ts (feature src/features/orders), which src/features/orders keeps private (it exposes { files: [feature.ts] }). No declared path allows this: either the import or the structure is wrong.

By rule and module:
  import-outside-reach  src/features/refunds  1

1 finding
```
