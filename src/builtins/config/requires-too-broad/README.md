# requires-too-broad

Report an archetype slot that its uses fill with a whole group.

An archetype's `requires` says what each instance needs from where it is used. `requires: [testing]` says only that it
takes whatever the `testing` group holds, which is written elsewhere and can differ from one use to the next. Requiring
the modules by name keeps the interface on the archetype, where a reader looks for it.

## Example

```yaml
project:
  ruleset: [warp:boundaries]
  modules:
    engine:
      dir: src/engine
      modules:
        rename: { dir: rename, archetype: capability, test: { dependencies: [testing] } }
      archetypes:
        capability:
          entry: '{name}.ts'
          test:
            requires: [testing]
            modules: { tests: { files: '*.test.ts', of: [self], dependencies: [testing] } }
  test:
    provides: { testing: [shared, npm:vitest] }
    modules:
      shared: { dir: src/testing }
```

Incorrect config:

```text
warp.yaml:12 [requires-too-broad] project.engine.archetypes.capability.test.requires names testing, which its uses fill with the group project.test.provides.testing as a whole: shared, npm:vitest. Say what it needs instead: require [shared], and name npm:vitest in the dependencies of the modules that use them.
```

Correct config, with the use unchanged: `testing` now fills the `shared` slot by its entry's name.

```yaml
      archetypes:
        capability:
          entry: '{name}.ts'
          test:
            requires: [shared]
            modules: { tests: { files: '*.test.ts', of: [self], dependencies: [shared, npm:vitest] } }
```

## How to fix

Replace the slot with the modules the finding lists, or drop it when the group holds only packages. Name each package in
the `dependencies` of the archetype's modules that import it, since a slot can't be a package. The uses stay as they
are.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

A group fills a slot as a whole when the slot has the group's name, or when a map gives the slot the group:
`dependencies: { above: kit }`. Each such slot is reported once per archetype and group, at the line that declares it. A
group whose entries fill slots of their own names passes: `base` filling `requires: [domain, project]`. So does a module
that names a group in its own `dependencies`.

When an archetype uses itself, the slot passes if the group filling it includes that same slot. With
`provides: { sharedAbove: [shared, above] }`, a nested use with `dependencies: { above: sharedAbove }` gets the outer
instance's `shared` and everything the outer instance got as `above`. The modules `above` holds grow with each level, so
`requires` can't list them. A use inside a different archetype is reported, even when its group includes a slot of the
same name.

## When not to use it

When a slot is meant to take a kit that differs on purpose from one use to the next. Turn the rule off on those uses:
`ruleset: { rules: { requires-too-broad: off } }`.
