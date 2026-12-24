# chain-outside-reach

Report each chain, such as `scope.disk.rename()`, that goes through a module in the file's
[reach](../../../../docs/concepts.md#reach) to use one outside it.

`scope.disk.rename(from, to)` ties its file to the module that declares `disk`'s type as firmly as an import would.
The file imports only the module that declares `scope`'s type, so neither its imports nor the config show the
dependency.

## Example

```yaml
project:
  ruleset: { rules: { chain-outside-reach: on } }
  modules:
    files: { dir: src/files }
    workspace: { dir: src/workspace, dependencies: [files] }
    moves: { dir: src/moves, dependencies: [workspace] }
```

Incorrect code:

```ts fragment
// src/moves/move.ts
import type { Scope } from '../workspace/scope.ts';

export const move = (scope: Scope, from: string, to: string) => scope.disk.rename(from, to);
```

```text
src/moves/move.ts:4 [chain-outside-reach] src/moves/move.ts (project.moves src/moves) uses, through Scope.disk, Disk.rename of src/files/disk.ts (project.files src/files), which is outside moves's reach. Have src/workspace offer what moves needs, or add files to project.moves.dependencies (warp.yaml:6).
```

Correct code, with the workspace offering the move:

```ts fragment
// src/moves/move.ts
export const move = (scope: Scope, from: string, to: string) => scope.move(from, to);
```

## How to fix

Have the module in the middle offer the operation, as `scope.move` does. It can then change what it's built on, and
keep any check of its own in one place.

When the file is meant to know both modules, make the config change the message gives. The message leaves it out when
warp finds none that avoids a loop between modules.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

- A chain is followed through calls, `await`, indexes, variables and destructuring, so `const { disk } = scope` and a
  `({ disk }: Scope)` parameter count. A value that a callback receives, as in `scopes.map((scope) => scope.disk)`,
  starts a new chain.
- Each member belongs to the type it's read from. When `Order` extends a type of another module, reading an inherited
  field from an `Order` is a use of `Order`. A type without a name, such as `{ x: number }`, belongs to no module.
- A type from a file that its module keeps private doesn't count, even when the module's surface hands it out.
- When the file also imports from the module it reaches,
  [`import-outside-reach`](../import-outside-reach/README.md) covers it.
- The module a chain goes through is one other than the file's own. A chain that reaches several modules outside reach is
  reported for the first.
- Chains in one file that go through the same member to the same outside file make one finding. Its value is the number
  of different members used from that outside file, so using more is worse.

## When not to use it

For a module that hands out others on purpose, such as a context object that holds every service. Give the
modules that use it the dependencies they reach, or turn the rule off for them.
