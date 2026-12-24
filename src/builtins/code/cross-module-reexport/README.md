# cross-module-reexport

Report each re-export of another module's file.

A file that re-exports another module's names turns its own module into a door to that one. Importers reach the other
module through it, and nothing in their imports shows the dependency.

## Example

```yaml
project:
  modules:
    domain: { dir: src/domain }
    ports: { dir: src/ports, dependencies: [domain] }
    application: { dir: src/application, dependencies: [domain, ports] }
  ruleset: [warp:boundaries]
```

Incorrect code:

```ts fragment
// src/application/index.ts
export * from '../domain/order.ts';
```

```text
src/application/index.ts:1 [cross-module-reexport] src/application/index.ts (project.application src/application) re-exports everything from src/domain/order.ts (project.domain src/domain), so its importers reach src/domain through src/application. Have importers that need it use src/domain directly, give src/application its own type that hides it, or move it into src/application if src/application owns it.
```

Correct code:

```ts fragment
// src/application/index.ts: a barrel over its own module
export { openProject } from './project.ts';
```

## How to fix

Have importers that need the other module use it directly, wrap it in a type the re-exporting module owns, or move the
other module inside the one that presents it.

A package's public entry may re-export its own modules: write `entry: index.ts` on the module that holds them.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

- A re-export is `export { x } from`, `export * from`, `export * as ns from`, or an imported name exported again with
  `export { x }` or `export default x`. Type-only re-exports count.
- A module owns its own files and the modules nested in it, so a barrel over those passes.
- There is one finding per pair of files. Its value is the number of names re-exported, 1 for `export *`.
- [`import-outside-reach`](../../config/import-outside-reach/README.md) reports a re-export of what the module may not
  import. This rule reports a re-export of what it may.

## When not to use it

When an archetype exists to present its siblings as one API and the structure can't change yet. Turn the rule off in the
ruleset of that archetype or module.
