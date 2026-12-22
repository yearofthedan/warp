# dead-config

Report a dependency, a surface or a module that the code doesn't use, and an `exposes` that repeats the default.

## Why

A declaration nothing uses still reads as a fact about the design. A stale dependency lets a module reach something it
never needs, so a new import there passes without anyone deciding it. A surface nobody imports is an API with no
callers. A module that nothing imports is either dead code or used from outside the project, and the config doesn't say
which. A module that matches no files describes code that has moved or never existed.

## Rule details

The rule judges the model as a whole and reports each finding at the config line that declares it. A declaration gets
one finding of a kind, except where `unimported` names its folders one by one. `details.kind` says which of five things
it found:

- `grant`: a `dependencies` or `requires` entry, a test module's included, that no file it covers imports through.
  A group's entry is judged across every module that takes the group, and an unused one is reported once, at the
  group.
  A use's `test.dependencies` entry that fills no `test.requires` is judged on that instance's tests. An archetype's declarations are judged across all its instances: one that imports through it is
  enough. Each use of an archetype must fill every slot it `requires`, so an entry is judged with the slot it fills,
  and an unused one is reported once, on the `requires`. A fence entry is judged on everything inside the fence.
  A `dependencies` entry that only test code inside imports through is reported too, with the advice to move it to
  `test.dependencies`, where it keeps production code inside from reaching it.
- `surface`: an `exposes`, `entry` or named surface, a test module's included, that no file outside the module
  imports. The root module's surface, the `entry` of a module directly below it, and the surface of a `public: true`
  module are what the project offers its own users, so they always count as used. A module without `exposes` declares
  no surface to judge. Where nothing a module offers is used, write `exposes: []`, or add `public: true` if it is used
  from outside the project. Removing the `exposes` or `entry` would open the module. Where one name in a list is unused,
  remove that name.
- `unimported`: an open module, one without `exposes` or `entry`, that no file outside it imports. A module used
  from outside the project, such as a command, says so with `public: true`. One that is private to the project, such
  as a lint plugin only its own tools load, says so with `exposes: []`.
  - A public module counts as used, and so do the modules that contain it and those it lists in `exposes`. A module
    inside it that `exposes` doesn't list is still judged.
  - Modules that share an archetype, or one `dir: '*'` declaration, are reported once when none of them is imported,
    and folder by folder when some are.
  - Where a module and the modules inside it all go unimported, only the outermost is reported. With `exposes: []` on
    the outer module, the ones inside are judged in turn.
  - An import from a test counts when the test names the module in its `dependencies`, as it does for a shared helper. A
    test that opens the module with `of` is testing it, so that import doesn't count.
  - Test modules are never reported.
- `default`: an `exposes: all`, which says what a module without `exposes` does already. It is left alone on a test
  archetype with `test.exposes`, where it opens the rest of the module.
- `empty`: a module whose `dir` or `files` matches no files. Its own `dependencies` and surface are covered by this
  one finding.

`details` gives the kind, where it is declared, the layer (`production` or `test`), the declaration as written
where the finding is about one, and the modules judged.

## Example

With this config:

```yaml
root:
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
warp.yaml:4 [dead-config] root.ports.dependencies names npm:zod, but nothing in src/ports imports through it. Remove it.
warp.yaml:4 [dead-config] root.ports exposes: { files: [store.ts] }, but nothing outside src/ports imports it. Write exposes: [] in its place, or use the module where it is needed.
warp.yaml:3 [dead-config] root.domain exposes: all, which is what a module does without exposes. Remove it, or list what other modules may import.
warp.yaml:5 [dead-config] root.legacy is open, but nothing outside src/legacy imports it. Remove the module, write public: true on it if something outside the project uses it, or write exposes: [] if nothing is meant to import it.
warp.yaml:6 [dead-config] root.styles matches no files: files: 'src/*.css' finds nothing in the root. Fix the pattern, or remove the module.
```

keyed `dead-config:grant:root.ports.dependencies->npm:zod`, `dead-config:surface:root.ports:exposes: { files: [store.ts] }`,
`dead-config:default:root.domain:exposes: all`, `dead-config:unimported:root.legacy` and
`dead-config:empty:root.styles`. Each has value 1.

## How to fix

Remove the declaration from the config, or fix the pattern of a module that matches nothing. For a surface with no
importers, write `exposes: []` in its place, or add `public: true` if it is used from outside the project. For a module
that nothing imports, delete its code and its declaration, import it where it is needed, write `public: true` on it if
it is used from outside the project, or write `exposes: []` if nothing is meant to import it.

## Options

None.

## When not to use it

When a config is being written ahead of the code it describes. Turn the rule off in that archetype's or module's
ruleset, `ruleset: { rules: { dead-config: off } }`, so it stays on everywhere else.
