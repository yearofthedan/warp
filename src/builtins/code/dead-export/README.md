# dead-export

Report an export that nothing uses, or that only tests use.

When an edit removes the last use of a function, the function stays behind with its tests, and everyone who reads or
changes the file still has to account for it.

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
export const total = (net: number) => net * 1.2;
export const discounted = (net: number) => net * 0.9;
```

```text
src/orders/total.ts:2 [dead-export] src/orders/total.ts exports discounted, but nothing uses it. Delete it.
```

Correct code:

```ts fragment
// src/orders/total.ts
export const total = (net: number) => net * 1.2;
```

## How to fix

| What uses the export | Fix |
| --- | --- |
| Nothing | Delete it, and any re-export of it. |
| Only tests | Delete it with its tests. If it is a helper for tests, move it to a file in a test module. |

If something outside the project uses it, such as a tool that loads the file by its path, write `public: true` on its
module. On a folder, name the file in its `exposes` or `entry` too.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

- A production export that both tests and its own file use isn't reported: the code is in use, and the tests need the
  export. An export of a test file is reported only when no other file uses it.
- An export that its own file uses isn't dead. [`overexposed-export`](../overexposed-export/README.md) reports it when no
  other file uses it.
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
