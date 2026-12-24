# unneeded-exposure

Report a name a module offers on its surface that no other module imports.

A name exported from a module's entry is a promise to keep it working, and a way in that a new caller can take without
anyone deciding it. When no other module imports it, taking it off the entry leaves it free to change inside the module.

## Example

```yaml
project:
  ruleset: [warp:exposure]
  modules:
    app:
      dir: src
      modules:
        billing: { dir: billing, entry: index.ts }
        ui: { dir: ui, dependencies: [billing] }
```

Incorrect code, an entry that exports a name only `billing` uses:

```ts fragment
// src/billing/index.ts
export { refund, reissue } from './refund.ts';
```

```text
src/billing/index.ts:1 [unneeded-exposure] src/billing/index.ts exports reissue on src/billing's surface, but nothing outside src/billing imports it. Stop exporting it from src/billing/index.ts, or keep the file off the surface.
```

Correct code: the entry exports what other modules import.

```ts fragment
// src/billing/index.ts
export { refund } from './refund.ts';
```

## How to fix

Remove the name from the surface file's exports. Files inside the module still import it from the file that declares it.
If the surface file itself declares the name, stop exporting it, or move it to a file off the surface.

If callers outside the project use the module, such as a library's public API below the top level, write `public: true`
on it.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

The rule judges a module whose surface is a set of files it chose: an `entry`, or `exposes: { files: [...] }`.

```text
src/billing/                       entry: index.ts
├── index.ts                       exports refund, reissue
├── refund.ts                      declares refund, reissue
└── audit.ts                       imports reissue   inside billing, doesn't count
src/ui/page.ts                     imports refund    from outside, counts
```

`reissue` is on `billing`'s surface, and nothing outside `billing` imports it.

- A use is matched to the declaration, so a name re-exported under another name counts as used when either is imported.
- A namespace import, `import * as billing from '../billing/index.ts'`, uses every name the file exports.
- Type-only imports count. Tests don't, since a name only tests import is not part of the API.
- What the project offers its own users isn't judged: the `entry` of a module directly under `project`, and the surface
  of a `public: true` module.
- Names that a surface file passes on with `export * from` aren't judged.

## When not to use it

When a module's surface is being written ahead of the code that will use it. Turn the rule off on that module until
then.
