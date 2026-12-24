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

- `feature` is every folder, `dir: '*'`, each an instance of the `feature` archetype. Its `entry`, `feature.ts`, is its
  one way in. A feature reaches `helpers` and `api`, and no other feature.
- `helpers` is the files beside the folders. They are meant for every feature, so they take the `warp:toolkit` ruleset.
- `list` is `index.ts`, which imports every feature's entry to put them together, so it takes the `warp:wiring` ruleset.

Every feature calls `get` from `api` on purpose: that is what `api` is for. `scattered-use` would report `get` used by
three of `features`' children, so `features` ignores `api` for that rule alone, and still counts every other module its
features share.

```yaml warp.yaml
project:
  modules:
    api: { files: src/api.ts }
    features:
      dir: src/features
      exposes: [list]
      ruleset: { rules: { scattered-use: { ignore: [api] } } }
      archetypes:
        feature:
          entry: feature.ts
          test:
            modules: { tests: { files: '*.test.ts', of: [self], dependencies: [npm:vitest] } }
      modules:
        list: { files: index.ts, dependencies: [feature], ruleset: [warp:wiring] }
        helpers: { files: '*.ts', ruleset: [warp:toolkit] }
        feature: { dir: '*', archetype: feature, dependencies: [helpers, api] }
    main: { files: src/main.ts, dependencies: [features], public: true }
  test:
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
findings](../fixing-findings.md#read-it-as-a-question-about-the-design) describes: a row that both features show is
shared, so `orderRow` moves into `helpers` beside `money`, and each feature imports it from there.

```sh
warp check
```

```text stdout
src/features/refunds/feature.ts:2 [import-outside-reach] src/features/refunds/feature.ts (feature src/features/refunds) imports src/features/orders/orderRow.ts (feature src/features/orders), which src/features/orders keeps private (it exposes { files: [feature.ts] }). No declared path allows this: either the import or the structure is wrong.

By rule and module:
  import-outside-reach  src/features/refunds  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

1 finding
```
