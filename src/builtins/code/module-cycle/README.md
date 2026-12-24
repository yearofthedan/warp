# module-cycle

Report each loop among sibling modules.

Modules that import each other have to be understood, tested and moved as one. The files need not form a loop
themselves: `ui` and `application` loop when any file in each imports any file in the other.

## Example

```yaml
project:
  modules:
    domain: { dir: src/domain }
    infra: { dir: src/infra, dependencies: [domain] }
  ruleset: [warp:boundaries]
```

Incorrect code:

```ts fragment
// src/domain/order.ts
import { connect } from '../infra/db.ts';
```

```ts fragment
// src/infra/db.ts
import { order } from '../domain/order.ts';
```

```text
src/domain/order.ts:1 [module-cycle] src/domain and src/infra import each other in a loop: src/domain -> src/infra (src/domain/order.ts:1 imports src/infra/db.ts), src/infra -> src/domain (src/infra/db.ts:1 imports src/domain/order.ts). Break it at one of these imports: move what both sides need into a module they both use, or have the inner module own an interface that the outer one implements.
```

Correct code: `domain` owns the interface, and `infra` implements it.

```ts fragment
// src/domain/order.ts
export interface Orders {
  save(order: Order): void;
}
```

```ts fragment
// src/infra/db.ts
import type { Orders } from '../domain/order.ts';
```

## How to fix

Move what both sides need into a module they both use, or have the inner module own an interface the outer one
implements.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

An import counts toward the two children of the deepest module that holds both files:

```text
src/
├── domain/order.ts     ─┐ imports infra/db.ts: domain → infra
└── infra/
    ├── db.ts           ─┘ imports domain/order.ts: infra → domain
    └── pool/pool.ts       an import from here counts as infra → domain too
```

A module's own files belong to the module itself, and test modules' imports don't count.

Each loop is one finding, whose value is the number of file pairs that cross. `check` shows it at the first crossing
import by path, and [`diff`](../../../../docs/diff.md#new-and-worse) at the one the change added.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `types` | `'count'` | `'count'` counts type-only imports, since a type couples two modules as much as a value does. `'ignore'` leaves them out, for a loop that matters only at run time. |

## When not to use it

For modules that are meant to use each other, such as plugins. Turn the rule off on the module that holds them:
`on: { project.plugins: { module-cycle: off } }`.
