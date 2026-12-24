# duplicate-exposure

Report a file on its module's surface that re-exports another file on the same surface.

A barrel that re-exports a file the module also exposes gives importers two ways to the same names. Some import the
barrel and some the file, and the surface stops saying which is meant.

## Example

`domain` exposes both its barrel and the file the barrel re-exports:

```yaml
project:
  modules:
    domain: { dir: src/domain, exposes: { files: [index.ts, order.ts] } }
    ui: { dir: src/ui, dependencies: [domain] }
  ruleset: [warp:exposure]
```

Incorrect code:

```ts fragment
// src/domain/index.ts
export { order } from './order.ts';
```

```text
src/domain/index.ts:1 [duplicate-exposure] src/domain/index.ts (project.domain src/domain) re-exports src/domain/order.ts, which src/domain also exposes, so importers have two ways to the same names. Pick one way in: stop re-exporting it, or take it off what src/domain exposes.
```

Correct config: `domain` exposes `{ files: [index.ts] }`, so the barrel is the one way in.

## How to fix

Expose only the barrel, or expose the files and delete the barrel's re-export.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

- A module without `exposes` exposes every file it owns, so a barrel in one is reported too.
- A file is on its module's surface when the module exposes it, or passes it on from a child's surface. A re-export of a
  private file passes, since the barrel is then the one way to it.
- A re-export is `export ... from`, or an imported name exported again.
- There is one finding per barrel. Its value is the number of files it re-exports that a module also exposes, so
  `warp diff` reports a barrel when that number grows.

## When not to use it

While moving a module from exposed files to a barrel, or back. Turn the rule off for that module until the move is done.
