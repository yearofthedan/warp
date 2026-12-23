# duplicate-exposure

Report each re-export, in a file on its module's surface, of another file on the same surface.

A barrel that re-exports a file the module also exposes gives importers two ways to the same names. Some import the
barrel and some the file, and the surface stops saying which is meant.

## Example

`domain` exposes both its barrel and the file the barrel re-exports:

```yaml
project:
  modules:
    domain: { dir: src/domain, exposes: { files: [index.ts, order.ts] } }
    ui: { dir: src/ui, dependencies: [domain] }
  ruleset: [warp:boundaries]
```

Incorrect code:

```ts fragment
// src/domain/index.ts
export { order } from './order.ts';
```

```text
src/domain/index.ts:1 [duplicate-exposure] src/domain/index.ts (project.domain src/domain) re-exports src/domain/order.ts (project.domain src/domain), and src/domain exposes both, so importers have two ways to the same names. Keep one: stop re-exporting it, or narrow what src/domain exposes to one of them.
```

Correct config: `domain` exposes `{ files: [index.ts] }`, so the barrel is the one way in.

## How to fix

Expose only the barrel, or expose the files and delete the barrel's re-export.

## What counts

- A module without `exposes` exposes every file it owns, so a barrel in one is reported too.
- A file is on its module's surface when the module exposes it, or passes it on from a child's surface. A re-export of a
  private file passes, since the barrel is then the one way to it.
- A re-export is `export ... from`, or an imported name exported again.
- There is one finding per pair of files. Its value is the number of names re-exported.

## When not to use it

While moving a module from exposed files to a barrel, or back. Turn the rule off for that module until the move is done.
