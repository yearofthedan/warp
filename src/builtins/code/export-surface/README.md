# export-surface

Report a module whose interface, as other modules use it, is wider than its limit.

## Why

Every name a caller has to know to use a module widens its interface: a function, a class, a constant or a type. A
wide interface means the module does many things for many callers, and each change to it reaches them. `exposes`
says which files other modules may import. This rule counts what they actually import, so it measures the interface
in use.

## Rule details

For each module, the rule counts the distinct names that files outside it import from the files it owns. Values and
types count alike, and the message shows the split. A name declared in a submodule counts for that submodule alone.

```text
src/domain/
├── clock.ts          exports now
├── model/order.ts    exports Order, cancel, Price
└── rules/rule.ts     imports Order, cancel, Price; exports run
src/app/main.ts       imports now, Order, cancel, run
```

`src/domain/model` counts 3 names: `Order`, `cancel` and `Price`, whoever imports them. `src/domain/rules` counts
`run`. `src/domain` counts `now`, the one name `app` imports from a file `domain` owns. What `rules` takes from `model`
stays inside `domain`.

- Every module is judged on its own files, against the limit in its own ruleset. A layer is narrowed by splitting the
  submodule that is wide, so the submodule's names are its finding, not the layer's.
- Production files count. Tests and re-exports don't: a name imported through a barrel counts at the file that
  declares it.
- A namespace import counts each member used through it, by the file that declares it: `orders.total()` counts
  `total`. A use in a type position isn't seen through a namespace.

The finding sits on the file with the most of those names. Its value is the number of names, and its `details` give
the module, the value and type counts, and the names by file.

## Example

```yaml
root:
  ruleset: { extends: [warp:coupling], rules: { export-surface: { max: 2 } } }
  modules:
    orders: { dir: src/orders }
    app: { dir: src/app, dependencies: [orders] }
```

Incorrect code, three names used from outside `orders`:

```ts fragment
// src/app/main.ts
import { cancel, refund, type Order } from '../../orders/order.ts';
```

```text
src/orders/order.ts:1 [export-surface] src/orders offers 3 names that other modules use (2 values, 1 type). Its limit here is 2. Other modules may import every file it owns: split it, or give it an exposes that lists fewer.
```

Correct code: `orders` offers one entry point that takes what to do.

```ts fragment
// src/app/main.ts
import { settle } from '../../orders/order.ts';
```

## How to fix

Split the module along the groups of names its callers use together, or put a smaller front on it. A module without
[`exposes`](../../../../docs/config.md#reach) lets others import every file it owns: give it an `entry`, or an
`exposes` that lists the files meant for them.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `max` | `20` | The most names other modules may import from the module. |

## When not to use it

For a module meant to be shared, such as strings or helpers, where offering many small names is the point. Turn the
rule off on that module.
