# dead-config

Report a dependency, a surface or a module that the code doesn't use, or an `exposes: all`, which repeats the default.

An unused declaration still reads as a fact about the design. A stale dependency lets a new import pass without anyone
deciding it. A module nothing imports is either dead code or used from outside the project, and the config should say
which.

## Example

With this config:

```yaml
project:
  modules:
    domain: { dir: src/domain, exposes: all }
    ports: { dir: src/ports, exposes: { files: [store.ts] }, dependencies: [domain, npm:zod] }
    legacy: { dir: src/legacy }
    styles: { files: 'src/*.css' }
  ruleset: [warp:boundaries]
```

and these files:

```text
src/domain/order.ts
src/legacy/report.ts
src/ports/store.ts     imports ../domain/order.ts
```

the rule reports:

```text
warp.yaml:4 [dead-config] project.ports.dependencies names npm:zod, but nothing in src/ports imports through it. Remove it.
warp.yaml:4 [dead-config] project.ports exposes: { files: [store.ts] }, but nothing outside src/ports imports it. Write exposes: [] in its place, or use the module where it is needed.
warp.yaml:3 [dead-config] project.domain exposes: all, which is what a module does without exposes. Remove it, or list what other modules may import.
warp.yaml:5 [dead-config] project.legacy is open, but nothing outside src/legacy imports it. Remove the module, write public: true on it if something outside the project uses it, or write exposes: [] if nothing is meant to import it.
warp.yaml:6 [dead-config] project.styles matches no files: files: 'src/*.css' finds nothing in the project. Fix the pattern, or remove the module.
```

## How to fix

`details.kind`, also the second part of the finding's key, says what it found:

| Kind | What is unused | Fix |
| --- | --- | --- |
| `grant` | An entry in `dependencies`, `requires` or a group. | Remove it. If only test code imports through it, move it to `test.dependencies`. |
| `surface` | An `exposes` or `entry`, or one name in it. | Remove the one name. For a whole surface, write `exposes: []`, or add `public: true` if it is used from outside the project. Deleting the `exposes` would open the module. |
| `unimported` | An open module, one without `exposes` or `entry`. | Delete it, or import it where it is needed. If it is used from outside the project, write `public: true`, and on a folder also an `exposes` or `entry` naming the files used. Write `exposes: []` if nothing is meant to import it, such as a lint plugin. |
| `empty` | A module whose `dir` or `files` matches no files, or a line that adds to an inherited test module, in a module with no files that test module matches. | Fix the pattern, or remove the module. Remove a line that only adds. |
| `default` | An `exposes: all`, which repeats the default. | Remove it. |

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts as used

- **Chains.** A dependency counts as used when a file goes through another module to use it, even if no file imports
  from it, as `scope.disk.rename()` does in the [`chain-outside-reach`](../chain-outside-reach/README.md) example. That
  rule reports the chain when the dependency is missing.
- **Shared declarations.** An entry of an archetype or a group counts as used when any instance, or any module that
  takes the group, imports through it. An unused one is reported once, at the group or at the archetype's `requires`. A
  [fence](../../../../docs/config.md#fences) entry counts when anything inside does. An entry of an
  [inherited test module](../../../../docs/config.md#inherited-test-modules) counts when the tests of any module that
  inherits it import through it, and an unused one is reported once, where it is written.
- **Surfaces from outside.** The surface of a `public: true` module, and the `entry` of a module directly under
  `project`, always count. The modules that contain a public module count as used, and so do those inside it that its
  `exposes` lists.
- **Imports from tests.** An import counts when the test names the module in its `dependencies`, as for a shared helper.
  A test that opens the module with `of` is testing it, so its import doesn't.
- **Repeated modules.** Modules that share an archetype or a `dir: '*'` are reported once when none is imported, and
  folder by folder when some are. Where a module and those inside it are all unimported, only the outermost is reported.
- **Test modules** are never reported as unimported.

## When not to use it

When a config is being written ahead of the code it describes. Turn the rule off on that module or archetype:
`ruleset: { rules: { dead-config: off } }`.
