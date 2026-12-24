# unrelated-file-parts

Report a large file whose code falls into unrelated groups.

A large file whose members share nothing is several files in one, and a reader has to load all of it to change one part.
A large file about one idea is better left whole, since cutting it spreads the idea across two places.

## Example

With `rules: { unrelated-file-parts: { maxLines: 4 } }` in a ruleset.

Incorrect code:

```ts fragment
// src/mixed.ts
const rate = 0.2;
export const tax = (n: number) => n * rate;
export const gross = (n: number) => n + tax(n);

export const shout = (s: string) => s.toUpperCase();
export const banner = (s: string) => `** ${shout(s)} **`;
```

```text
src/mixed.ts:1 [unrelated-file-parts] src/mixed.ts is 6 lines (tripwire 4) and its top-level code falls into 2 groups that share no calls, top-level state or types: [rate, tax, gross] (lines 1-3); [shout, banner] (lines 5-6). Each group can move to its own file.
```

Correct code, one file per group:

```ts fragment
// src/pricing.ts
const rate = 0.2;
export const tax = (n: number) => n * rate;
export const gross = (n: number) => n + tax(n);
```

```ts fragment
// src/text.ts
export const shout = (s: string) => s.toUpperCase();
export const banner = (s: string) => `** ${shout(s)} **`;
```

## How to fix

Move each group the message names into a file of its own, or connect the groups if they are one idea.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

The measure is LCOM4 over the file's top-level functions and classes. Two are linked when one references the other, or
both reference the same top-level state or type declared in the file. Top-level statements that declare nothing count
together as one member.

A file whose members form one group passes at any size. The finding's value is the number of groups.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `maxLines` | `200` | A file is checked once it is longer than this. |

## When not to use it

For files that are lists by design, such as a set of independent helpers or a file of constants. Turn the rule off for
that module.
