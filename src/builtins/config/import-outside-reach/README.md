# import-outside-reach

Report each import outside the importer's [reach](../../../../docs/concepts.md#reach).

Layers protect anything only while dependencies point one way. Once the domain imports an adapter, changing the database
means changing the domain, and its tests need the database.

## Example

```text
src/
├── api/orders.ts
├── db/orders.ts
└── domain/
    ├── order.ts
    └── pricing.ts
```

```yaml
project:
  modules:
    domain: { dir: src/domain, exposes: { files: [order.ts] } }
    db: { dir: src/db, dependencies: [domain] }
    api: { dir: src/api, dependencies: [domain] }
  ruleset: [warp:boundaries]
```

Incorrect code:

```ts fragment
// src/api/orders.ts
import { price } from '../domain/pricing.ts'; // domain exposes only order.ts
import { save } from '../db/orders.ts'; // api's dependencies list only domain
```

```text
src/api/orders.ts:2 [import-outside-reach] src/api/orders.ts (project.api src/api) imports src/domain/pricing.ts (project.domain src/domain), which src/domain keeps private (it exposes { files: [order.ts] }). Import what src/domain exposes instead. Or, if src/domain/pricing.ts should be public, add 'pricing.ts' to the files of project.domain.exposes (warp.yaml:3).
src/api/orders.ts:3 [import-outside-reach] src/api/orders.ts (project.api src/api) imports src/db/orders.ts (project.db src/db), which is outside api's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add db to project.api.dependencies (warp.yaml:5). (+1 more in reach)
```

Correct code:

```ts fragment
// src/api/orders.ts
import { order } from '../domain/order.ts';
```

## How to fix

If the import breaks the design, move the code, or import what the target module exposes. If the design has changed,
make the config change the message gives. [Fixing findings](../../../../docs/fixing-findings.md) helps you choose.

When no change to the config allows the import without a loop between modules, the message says so. Then the import or
the structure is wrong.

## What counts

- A file may import the rest of its own module and what its module's `dependencies` name.
  [config.md](../../../../docs/config.md#reach) says how barrels and surfaces are judged.
- Type-only imports count.
- There is one finding per pair of files. Its value is the number of names imported, so importing more across the same
  boundary is worse.
- [`package-outside-reach`](../package-outside-reach/README.md) covers packages.
  [`cross-module-reexport`](../../code/cross-module-reexport/README.md) reports the file that passes on another module's
  names.

## When not to use it

For code with no direction to keep, such as scripts. Give its module `dependencies` that list what it may reach, or turn
the rule off for that module.
