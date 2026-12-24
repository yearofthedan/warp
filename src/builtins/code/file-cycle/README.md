# file-cycle

Report each loop among files.

Files that import each other load in an order that depends on who imports first, so a value can be undefined when it is
read. A loop also ties the files together: each changes and moves with the others.

## Example

Incorrect code:

```ts fragment
// src/order.ts
import { price } from './price.ts';
export const order = (id: string) => ({ id, total: price(id) });
```

```ts fragment
// src/price.ts
import { order } from './order.ts';
export const price = (id: string) => (order(id).id === '' ? 0 : 1);
```

```text
src/order.ts:1 [file-cycle] src/order.ts and src/price.ts import each other in a loop: src/order.ts:1 imports src/price.ts, src/price.ts:1 imports src/order.ts. Break it at one of these imports: move what both need into a file they both import, or invert one import.
```

Correct code: `price.ts` works from the id alone.

```ts fragment
// src/price.ts
export const price = (id: string) => (id === '' ? 0 : 1);
```

## How to fix

Move what both files need into a file they both import, or invert one import.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

A set of files that all reach each other is one finding, whose value is the number of imports among them. `check` shows
it at the first of those imports, and [`diff`](../../../../docs/diff.md#new-and-worse) at the one the change added.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `types` | `'count'` | `'count'` counts type-only imports, since a type couples two files as much as a value does. `'ignore'` leaves them out, for a loop that matters only at run time. |

## When not to use it

For generated code whose files import each other by design. Turn the rule off for that module.
