# dead-export

Report an export that no other file uses, or that only tests use.

When an edit removes the last use of a function, the function stays behind with its tests, and everyone who reads or
changes the file still has to account for it. An export that only its own file uses looks like something other files
depend on, so changing it seems riskier than it is.

## Example

```yaml
project:
  ruleset: [warp:dead-code]
  modules:
    orders: { dir: src/orders }
    app: { files: src/main.ts, dependencies: [orders], public: true }
```

Incorrect code, where `main.ts` imports only `total`:

```ts fragment
// src/orders/total.ts
export const taxRate = 0.2;
export const total = (net: number) => net * (1 + taxRate);
export const discounted = (net: number) => net * 0.9;
```

```text
src/orders/total.ts:1 [dead-export] src/orders/total.ts exports taxRate, but only src/orders/total.ts uses it. Stop exporting it.
src/orders/total.ts:3 [dead-export] src/orders/total.ts exports discounted, but nothing uses it. Delete it.
```

Correct code:

```ts fragment
// src/orders/total.ts
const taxRate = 0.2;
export const total = (net: number) => net * (1 + taxRate);
```

## How to fix

| What uses the export | Fix |
| --- | --- |
| Nothing | Delete it, and any re-export of it. |
| Only its own file | Remove `export`. |
| Only tests | Delete it with its tests. If it is a helper for tests, move it to a file in a test module. |

If something outside the project uses it, such as a tool that loads the file by its path, write `public: true` on its
module.

## What counts

- A production export that both tests and its own file use isn't reported: the code is in use, and the tests need the
  export. An export of a test file is reported only when no other file uses it.
- A type, interface or enum that its own file uses isn't reported, since callers may need the name of a type in a
  function's signature.
- Re-exporting a value isn't a use of it. When nothing imports the value, from its file or from the barrel, the finding
  is at the declaration. Re-exporting a type by name is a use, and `export *` isn't.
- `import * as orders`, `import('./orders.ts')` and an import for side effects use every name the file exports.
- What the project offers its own users isn't judged: the `entry` of a module directly under `project`, and the surface
  of a `public: true` module.
- A use in a file that the config's `tsconfig` leaves out isn't seen. Before deleting an export, search for its name in
  those files, or add them to `tsconfig`.
- Names exported from a destructuring, `export const { a, b } = make()`, aren't judged.

[`unneeded-exposure`](../unneeded-exposure/README.md) judges only a module's `entry` or exposed files, and reports a
name there that no other module imports, even when files inside the module use it. With both rules on, each can report
the same unused name.

## When not to use it

For generated code, or code written ahead of what will use it. Turn the rule off for that module.
