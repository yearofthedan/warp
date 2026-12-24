# overshared-export

Report an exported value used across more boundaries than its module allows.

When every layer calls a function, a change to it reaches them all, and each caller holds a piece of the orchestration.
For a utility such as a strings table that is the point. For a domain function it usually means callers skip the one way
in that should front it.

## Example

```yaml
project:
  ruleset: { extends: [warp:coupling], rules: { overshared-export: { max: 2 } } }
  modules:
    domain: { dir: src/domain }
    ui: { dir: src/ui, dependencies: [domain] }
    jobs: { dir: src/jobs, dependencies: [domain] }
    app: { dir: src/app, dependencies: [domain] }
```

Incorrect code, `cancelOrder` called from three layers:

```ts fragment
// src/domain/order.ts
export const cancelOrder = (order: Order) => order.id;
```

```ts fragment
// src/ui/cart.ts, src/jobs/expire.ts and src/app/main.ts
import { cancelOrder } from '../domain/order.ts';
```

```text
src/domain/order.ts:4 [overshared-export] cancelOrder, exported by src/domain, is used across 3 boundaries: src/app, src/jobs and src/ui. Its limit here is 2. Give its consumers one way in, such as a function that does the work they repeat with it.
  src/app: src/app/main.ts:3
  src/jobs: src/jobs/expire.ts:3
  src/ui: src/ui/cart.ts:3
```

Correct code: one use case fronts the domain, and the layers call it.

```ts fragment
// src/application/orders.ts
import { cancelOrder } from '../domain/order.ts';
export const cancel = (id: string) => cancelOrder(load(id));
```

## How to fix

Give the consumers one way in, such as an application use case, and narrow who reaches the exporter. When
several consumers build the same thing from the value, have its module offer that instead.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

Each consumer counts as the module just below the nearest module it shares with the exporter:

```text
src/
├── domain/order.ts       exports cancelOrder
├── ui/
│   ├── cart/cart.ts      uses cancelOrder ─┐ one boundary: src/ui
│   └── orders/orders.ts  uses cancelOrder ─┘
├── jobs/expire.ts        uses cancelOrder    src/jobs
└── app/main.ts           uses cancelOrder    src/app
```

`cancelOrder` is used across 3 boundaries, however many modules `ui` is split into.
[`scattered-use`](../scattered-use/README.md) counts how many of `ui`'s modules use it.

- Functions, classes, constants, and members reached through a value count. Types and their data fields don't, since
  domain types are meant to be used widely: reading `order.id`, where `Order` is an interface, isn't a use of
  `Order#id`.
- A method or function-typed field of an interface counts, since calling it shares behaviour.
- A type's data field read from an exported constant counts as a use of the constant: with
  `export const current: Order`, `current.id` counts against `current`.
- Tests and re-exports don't count. A use through a barrel counts for the name its declaring file exports.
- A use through a member counts against that member, so each part of a widely used class or table is judged on its own:
  `order.cancel()` counts against `Order#cancel`, `strings.header.title` against `strings#header`, and a namespace
  import's `orders.total()` against `total`.
- The limit is read at the exporter's module.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `max` | `3` | The most boundaries an exported value may be used across. |

## When not to use it

For a module whose exports are meant to be used everywhere, such as a strings table or the project's error types. Turn
the rule off on that module.
