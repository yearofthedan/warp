# wide-interface

Report a module whose interface, as other modules use it, is wider than its limit.

Every name a caller has to know to use a module widens its interface. A wide one means the module does many things for
many callers, and each change to it reaches them. `exposes` says which files other modules may import, and this rule
counts the names they do import.

## Example

```yaml
project:
  ruleset: { extends: [warp:coupling], rules: { wide-interface: { max: 2 } } }
  modules:
    orders: { dir: src/orders }
    app: { dir: src/app, dependencies: [orders] }
```

Incorrect code, three names used from outside `orders`:

```ts fragment
// src/app/main.ts
import { cancel, refund, type Order } from '../orders/order.ts';
```

```text
src/orders/order.ts:1 [wide-interface] src/orders offers 3 names that other modules use (2 values, 1 type). Its limit here is 2. Other modules may import every file it owns: split it, or give it an exposes that lists fewer.
```

Correct code: `orders` offers one entry point that takes what to do.

```ts fragment
// src/app/main.ts
import { settle } from '../orders/order.ts';
```

## How to fix

Split the module along the groups of names its callers use together, or put a smaller front on it. A module without
[`exposes`](../../../../docs/config.md#reach) lets others import every file it owns: give it an `entry`, or an `exposes`
that lists the files meant for them.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

The rule counts the distinct names, values and types alike, that files outside a module import from the files it owns. A
name declared in a submodule counts for that submodule alone:

```text
src/domain/
├── clock.ts          exports now
├── model/order.ts    exports Order, cancel, Price
└── rules/rule.ts     imports Order, cancel, Price; exports run
src/app/main.ts       imports now, Order, cancel, run
```

- `src/domain/model` counts 3: `Order`, `cancel` and `Price`.
- `src/domain/rules` counts 1: `run`.
- `src/domain` counts 1: `now`, from a file it owns itself.

Tests and re-exports don't count: a name imported through a barrel counts at the file that declares it. A namespace
import counts each value used through it, so `orders.total()` counts `total`. A type used through a namespace isn't
counted.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `max` | `20` | The most names other modules may import from the module. |

## When not to use it

For a module meant to be shared, such as strings or helpers, where offering many small names is the point. Turn the rule
off on that module.
