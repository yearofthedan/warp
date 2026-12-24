# undeclared-public-surface

Report a public folder that doesn't say which of its files are used from outside the project.

`public: true` tells warp that a module's surface has users it can't see. A folder without `exposes` or `entry` has
every file on its surface, so rules such as [`dead-export`](../../code/dead-export/README.md) and
[`dead-method`](../../code/dead-method/README.md) take every export in it as used, and code that nothing uses stays
there unreported.

## Example

Incorrect config, where only `src/adapters/cli.ts` is used from outside, to start the command:

```yaml
project:
  ruleset: [warp:exposure]
  modules:
    adapters: { dir: src/adapters, public: true }
```

```text
warp.yaml:4 [undeclared-public-surface] project.adapters doesn't say which of its files are used from outside the project, so public: true on src/adapters counts every export there as used. Name those files with exposes or entry.
```

Correct config:

```yaml
project:
  ruleset: [warp:exposure]
  modules:
    adapters: { dir: src/adapters, public: true, exposes: { files: [cli.ts] } }
```

## How to fix

Find the files that something outside the project loads, such as a `bin`, `main` or `exports` in `package.json`, a
script tag, or a folder a framework loads by convention, such as Next.js's `pages/`. Name them with `exposes` or `entry`.
Include the files that other modules import, since `exposes` limits those too.

When the module uses an archetype, write the `exposes` or `entry` on the archetype.

If a library does offer every file, write `exposes: { files: ['**'] }`.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

- `exposes: all` is reported too: it is the default, so every file stays on the surface.
- A `files` module isn't judged: its `files` name what is public.
- A folder with modules inside is judged by its own `exposes` or `entry`. Theirs don't stand in for it, because its own
  files are still open.
- An archetype is reported once, naming its public instances.

## When not to use it

When a framework loads most of a folder's files by path and the list would change with every new file. Turn the rule off
on that module: `ruleset: { rules: { undeclared-public-surface: off } }`.
