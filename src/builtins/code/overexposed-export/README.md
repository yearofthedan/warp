# overexposed-export

Report an export that only its own file uses.

It looks like something other files depend on, so changing it seems riskier than it is.

## Example

```yaml
project:
  ruleset: [warp:exposure]
  modules:
    orders: { dir: src/orders }
    app: { files: src/main.ts, dependencies: [orders], public: true }
```

Incorrect code, where `main.ts` imports only `total`:

```ts fragment
// src/orders/total.ts
export const taxRate = 0.2;
export const total = (net: number) => net * (1 + taxRate);
```

```text
src/orders/total.ts:1 [overexposed-export] src/orders/total.ts exports taxRate, but only src/orders/total.ts uses it. Stop exporting it.
```

Correct code:

```ts fragment
// src/orders/total.ts
const taxRate = 0.2;
export const total = (net: number) => net * (1 + taxRate);
```

## How to fix

Remove `export`. If something outside the project uses it, such as a tool that loads the file by its path, write
`public: true` on its module. On a folder, name the file in its `exposes` or `entry` too.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

- An export that nothing uses, or that only tests use, is dead: [`dead-export`](../dead-export/README.md) reports it.
- An export that both tests and its own file use isn't reported, since the tests need it.
- A type, interface or enum isn't reported, since callers may need the name of a type in a function's signature.
- What counts as a use, and what the project offers its own users, are the same as for
  [`dead-export`](../dead-export/README.md#what-counts).

## When not to use it

For generated code. Turn the rule off for that module.
