# unrelated-statements

Report a long function whose statements fall into unrelated groups.

A long function that does one thing step by step is often fine. One that does two unrelated things is two functions, and
a reader changing one has to wade through the other. Statements that share no data show where to split it.

## Example

With `rules: { unrelated-statements: { maxLines: 4 } }` in a ruleset.

Incorrect code:

```ts fragment
// src/handle.ts
export function handle(order: Order, log: (line: string) => void) {
  const placed = place(order);
  const id = placed.id;
  log(`placed ${id}`);
  const started = Date.now();
  const elapsed = Date.now() - started;
  console.log(elapsed);
}
```

```text
src/handle.ts:1 [unrelated-statements] Function handle in src/handle.ts:1 is 8 lines (tripwire 4) and its statements fall into 2 groups that share no locals: lines 2-4; lines 5-7. Each group can become its own function.
```

Correct code, the timing in a function of its own:

```ts fragment
// src/handle.ts
export function handle(order: Order, log: (line: string) => void) {
  const placed = place(order);
  log(`placed ${placed.id}`);
}

export function timed(run: () => void) {
  const started = Date.now();
  run();
  console.log(Date.now() - started);
}
```

## How to fix

Move each group the message names into a function of its own.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

The measure is LCOM4, as in [`unrelated-file-parts`](../unrelated-file-parts/README.md), over the statements of the
function's body. Two are linked when they share a parameter, a local or a `this.<member>`, and a statement that touches
none of these is left out. A guard clause, an `if` with no `else` that returns or throws, such as
`if (!config.enabled) return;`, is also linked to the statement after it.

The finding's value is the number of groups.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `maxLines` | `40` | A function is checked once it is longer than this. |

## When not to use it

For code where a long sequence of independent steps is the point, such as test setup or a migration script. Turn the
rule off for that module.
