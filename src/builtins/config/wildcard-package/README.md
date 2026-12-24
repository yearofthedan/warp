# wildcard-package

Report a `dependencies` entry of `'npm:*'` or `'node:*'`, with the packages to name instead.

`'npm:*'` grants every npm package, so a new import of `pg` into the domain passes without anyone deciding it. Naming
the packages makes each new one a change to the config, where it is reviewed.

## Example

```yaml
project:
  ruleset: [warp:boundaries]
  modules:
    store: { dir: src/store, dependencies: ['node:*'] }
```

Incorrect config, with `src/store/disk.ts` importing `node:fs` and `node:path`:

```text
warp.yaml:4 [wildcard-package] project.store.dependencies names node:*, which grants any Node.js built-in. Name the ones its files import instead: node:fs, node:path.
```

Correct config:

```yaml
project:
  ruleset: [warp:boundaries]
  modules:
    store: { dir: src/store, dependencies: ['node:fs', 'node:path'] }
```

## How to fix

Replace the glob with the packages the finding lists.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

- A scoped glob such as `'npm:@aws-sdk/*'` names one vendor and passes.
- Test modules and test groups may use a glob. A package that only tests import through a production glob is left out of
  the finding's list.
- A glob in a group is reported once, at the group.
- [`dead-config`](../dead-config/README.md) reports a glob that nothing imports through.

## When not to use it

While a config is first written over an existing project. Turn it off on the project,
`ruleset: { rules: { wildcard-package: off } }`, until the modules' packages are settled.
