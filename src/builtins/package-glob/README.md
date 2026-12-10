# package-glob

Report a `dependencies` entry of `'npm:*'` or `'node:*'`, with the packages the module's production files import
through it.

## Why

A module's packages are part of its design: in a hexagon the domain imports no I/O, and only the adapters talk to the
database driver. `'npm:*'` grants every npm package and `'node:*'` every Node.js built-in, so a new import of
`node:fs` or `pg` into that module passes without anyone deciding it. Naming the exact packages makes each new one a
change to the config, where it is reviewed.

## Rule details

The rule reports each bare `'npm:*'` or `'node:*'` in a production module's `dependencies`, an entry that fills a slot
of an archetype included, once per declaration. A glob in a production group is reported once, at the group, with the packages its
takers import through it. A scoped glob such as `'npm:@aws-sdk/*'` names one vendor and passes. Test modules and test
groups pass: a test may use whatever tooling it needs. A test that imports a package through a production
glob is not counted, so the list grants production code only what it uses.

A glob nothing imports through is [`dead-config`](../dead-config/README.md)'s to report. The finding sits on the config
line that declares the glob. Its value is the number of packages, and its `details` give where it is declared, the
glob and the packages.

## Example

```yaml
root:
  ruleset: [warp:boundaries]
  modules:
    store: { dir: src/store, dependencies: ['node:*'] }
```

Incorrect config, with `src/store/disk.ts` importing `node:fs` and `node:path`:

```text
warp.yaml:4 [package-glob] root.store.dependencies names node:*, which grants any Node.js built-in. Name the ones its files import instead: node:fs, node:path.
```

Correct config:

```yaml
root:
  ruleset: [warp:boundaries]
  modules:
    store: { dir: src/store, dependencies: ['node:fs', 'node:path'] }
```

## How to fix

Replace the glob with the packages the finding lists.

## Options

None.

## When not to use it

While a config is first written over an existing project, before its modules' packages are settled. Turn it off at
the root, `ruleset: { rules: { package-glob: off } }`, and on again once they are.
