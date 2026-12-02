# Fixing findings

**Audience:** anyone, person or agent, with a warp finding to fix.
**Purpose:** how to read a finding, and how to choose between changing the code and changing the config.

## Read the finding

```text
src/utils/slug.ts:1 [import-outside-reach] src/utils/slug.ts (root.utils src/utils) imports src/db/client.ts (root.db src/db), which is outside utils's reach. Add db to root.utils.dependencies (warp.yaml:4), or move the code.
```

| Part | Here | Means |
| --- | --- | --- |
| Location | `src/utils/slug.ts:1` | The file and line to change, for a code fix. |
| Rule | `[import-outside-reach]` | The rule that reports it. Its page is in [the rules table](rules.md). |
| Each file's module | `(root.utils src/utils)` | The module's path from its archetype or the root, then its folder. |
| Why | `outside utils's reach` | Why the config refuses the import. |
| Fixes | `Add db to root.utils.dependencies (warp.yaml:4), or move the code.` | A config change that would let the import through, at its line in `warp.yaml`, then the code fix. When none exists, the message says the import or the structure is wrong. |

`diff` puts `new:` or `worse (was N):` in front of the line. The `json` reporter gives the same finding with `key`,
`value` and `details`, which [rules.md](rules.md#findings) describes.

## Decide: is the dependency intended?

A finding says the code and the config disagree. One of them is wrong.

- **The code is wrong** when the import breaks the design: the domain reaching a database client, a utility reaching
  into an API handler. Move the code that needs the dependency into a module that may have it, or pass the dependency
  in from outside.
- **The config is wrong** when the design has changed and the import is how it should be now. Change the config in
  the same change as the code, so the reviewer sees both.

For the finding above, `utils` reading the database is a design change, so the usual fix is in the code: `slug.ts`
takes the value it needs as a parameter, and `api` passes it in.

## Fixes by rule

| Rule | Fix in the code | Fix in the config |
| --- | --- | --- |
| [`unclaimed-file`](../src/builtins/unclaimed-file/README.md) | Move the file into a module's folder. | Add a module that matches it. |
| [`unresolved-import`](../src/builtins/unresolved-import/README.md) | Fix the path, or add the file it names. | Nothing: the code is wrong. |
| [`import-outside-reach`](../src/builtins/import-outside-reach/README.md) | Import what the module exposes, or move the code. | Add the module to the importer's `dependencies`, or widen what the target exposes. |
| [`package-outside-reach`](../src/builtins/package-outside-reach/README.md) | Move the package import into a module that lists it. | Add `npm:name` to the importer's `dependencies`. |
| [`module-cycle`](../src/builtins/module-cycle/README.md), [`file-cycle`](../src/builtins/file-cycle/README.md) | Move what both sides need into a module or file they both use, or invert one import. | Turn `module-cycle` off on the module that holds modules meant to use each other. |
| [`surface-overlap`](../src/builtins/surface-overlap/README.md) | Delete the barrel's re-export. | Expose only the barrel. |
| [`cross-module-reexport`](../src/builtins/cross-module-reexport/README.md) | Have importers import the other module directly. | Move the other module inside the one that re-exports it. |
| [`file-cohesion`](../src/builtins/file-cohesion/README.md), [`class-cohesion`](../src/builtins/class-cohesion/README.md), [`function-cohesion`](../src/builtins/function-cohesion/README.md) | Split along the groups the message names. | Turn the rule off on a module whose files are lists by design. |
| [`cognitive-complexity`](../src/builtins/cognitive-complexity/README.md) | Find the separate ideas in the function and give each a name. | Turn the rule off on a module of generated code. |
| [`dead-config`](../src/builtins/dead-config/README.md) | Nothing: the config holds more than the code uses. | Remove the declaration. |

## Make an exception as narrow as its true reason

An exception to a rule goes where its reason is true, and no wider: a wider one hides findings the reason doesn't
cover. From narrowest to widest:

1. **Fix the code.** No exception at all, and the answer for most findings.
2. **Ignore one shared module.** `strings` is imported by every UI component on purpose, so the components' rule
   ignores `strings` alone, and still counts every other module:

   ```yaml fragment
   component:
     ruleset: { rules: { module-dependencies: { ignore: [strings] } } }
   ```

3. **Turn a rule off for a role.** A composition root imports every area because wiring them is its job, so
   `module-dependencies` is off on that module alone:

   ```yaml fragment
   main: { files: src/main.ts, ruleset: { rules: { module-dependencies: off } } }
   ```

   Rulesets bundle the settings for common roles: `warp:wiring` for a composition root, `warp:toolkit` for shared
   helpers, `warp:test` for tests. [config.md](config.md#rulesets) lists what each turns off.

4. **Change a threshold at the root.** A project that judges every module by a different `max` sets it once, at the
   root, for all of them.

## Work through existing findings one at a time

On an existing codebase, `warp check` reports findings that were there before the config. Each is the same choice:
change the config, or fix the code. `warp diff` reports only what a change makes new or worse, so they can be settled
one at a time while new work stays checked.
