# package-outside-reach

Report each package a file imports that no `dependencies` in its [reach](../../../../docs/config.md#reach) lists.

Which modules may use a package is part of the design: only the adapters talk to the database driver, and only the tests
import the test runner.

## Example

```yaml
project:
  modules:
    domain: { dir: src/domain }
    adapters: { dir: src/adapters, dependencies: [domain, npm:pg] }
  ruleset: [warp:boundaries]
```

Incorrect code:

```ts fragment
// src/domain/order.ts
import { Pool } from 'pg';
```

```text
src/domain/order.ts:1 [package-outside-reach] src/domain/order.ts (project.domain src/domain) imports pg, a package outside domain's reach. Move the code that needs it into a module that may import it. If the dependency is intended, add npm:pg to project.domain.dependencies (warp.yaml:3).
```

Correct code:

```ts fragment
// src/adapters/db.ts
import { Pool } from 'pg';
```

## How to fix

Move the code that needs the package into a module that lists it. If the dependency is intended, add `npm:name` to the
module's `dependencies`.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

There is one finding per file and package, at its first import. [config.md](../../../../docs/config.md#names) says how
`npm:x` and `*` match, and [Reach](../../../../docs/config.md#reach) which imports are package imports.

## When not to use it

For a module whose packages aren't part of the design, such as build scripts. Turn the rule off for that module.
