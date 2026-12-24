# oversized-module

Report a module whose own files hold more lines than its limit.

A module that keeps growing in small, tidy files is still holding more than one responsibility. Splitting a file to
satisfy [`unrelated-file-parts`](../unrelated-file-parts/README.md) leaves its module as big as before, so this rule
totals the module.

## Example

```yaml
project:
  ruleset: { extends: [warp:cohesion], rules: { oversized-module: { max: 6 } } }
  modules:
    pricing: { dir: src/pricing }
    orders: { dir: src/orders, dependencies: [pricing] }
```

Incorrect code, 8 lines in `orders`:

```ts fragment
// src/orders/order.ts
import { price } from '../pricing/price.ts';
export interface Order {
  id: string;
  total: number;
}
export const cancel = (order: Order) => price(order.total);
```

```ts fragment
// src/orders/refund.ts
import type { Order } from './order.ts';
export const refund = (order: Order) => order.total;
```

```text
src/orders/order.ts:1 [oversized-module] src/orders holds 8 lines in its own files (limit 6): src/orders/order.ts 6, src/orders/refund.ts 2. Split it into modules that each hold one responsibility.
```

Correct code: `refund` becomes a module of its own, depending on `orders`.

```yaml
orders: { dir: src/orders, dependencies: [pricing] }
refunds: { dir: src/refunds, dependencies: [orders] }
```

## How to fix

Split the module along its responsibilities, into sibling modules or into children of it.

If you choose to leave a module over the limit, raise `max` on that module alone, to about its current size, so the rule
still reports it when it grows:

```yaml fragment
orders: { dir: src/orders, ruleset: { rules: { oversized-module: { max: 2000 } } } }
```

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

A module's own files are the ones no child module claims. Tests don't count, and neither do files in no module.

```text
src/domain/
├── model/order.ts    60 ┐ src/domain/model: 110
├── model/price.ts    50 ┘
└── rules/rule.ts    150   src/domain/rules: 150
```

`src/domain` has no files of its own here, so it scores 0.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `max` | `1000` | The most lines a module's own files may hold. |

## When not to use it

For generated code. Turn the rule off on that module.
