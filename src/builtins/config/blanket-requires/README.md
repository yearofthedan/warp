# blanket-requires

Report an archetype slot that its uses fill with a group as a whole, with the modules and packages the group holds.

## Why

An archetype's `requires` is its interface: what each instance needs from where it is used. A slot named after a
group says nothing about what it takes. `requires: [testing]` takes whatever the `testing` group in scope at each use
holds, so the archetype's interface is written somewhere else, and can differ from one use to the next. Requiring the
modules by name keeps the interface on the archetype, where a reader looks for it.

A module that names a group in its own `dependencies` passes: the group resolves there, to one thing, and nothing is
left for a use to fill.

## Rule details

A group named on a use fills the slot of its own name as a whole. The rule reports each such slot once per archetype
and group, on the `requires` or `test.requires` that declares it. A group whose entries fill slots of their own names,
`base` filling `requires: [domain, project]`, passes, and so does a group that fills no slot.

The finding sits on the config line that declares the slot. Its value is the number of entries in the group, and its
`details` give where the slot is declared, the slot, the group, and the group's modules and packages.

## Example

```yaml
root:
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
      shared: { dir: src/testing, exposes: all }
```

Incorrect config:

```text
warp.yaml:12 [blanket-requires] root.engine.archetypes.capability.test.requires names testing, which its uses fill with the group root.test.provides.testing as a whole: shared, npm:vitest. Say what it needs instead: require [shared], and name npm:vitest in the dependencies of the modules that use them.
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

Replace the slot with the modules the finding lists, and name its packages in the `dependencies` of the archetype's
modules that import them. A package is never a slot. The uses stay as they are: the group now fills each slot by its
entries' names. Once each package is named where it is used, [`dead-config`](../dead-config/README.md) reports any
the archetype never imports.

## Options

None.

## When not to use it

When an archetype's slot is meant to take a kit that its uses assemble, and differs on purpose from one use to the
next. Turn it off on those uses, `ruleset: { rules: { blanket-requires: off } }`.
