# Config

**Audience:** anyone writing or changing a warp config.
**Purpose:** every part of the config language: its keys, modules, names, archetypes, reach, tests and rulesets.

The config is a `warp.yaml` next to the project's tsconfig. It declares the project's modules, what each may import and
offers, and which rules judge it. [good-config.md](good-config.md) says what to put in one, and
[`warp.yaml`](../warp.yaml) is the config warp checks itself with.

```yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
    rules: { complex-function: { max: 15 } }
  modules:
    domain: { dir: src/domain }
    application: { dir: src/app, dependencies: [domain] }
    adapters:
      dir: src/adapters
      dependencies: [domain, application, npm:pg]
      ruleset: { rules: { unrelated-file-parts: { maxLines: 300 } } }
```

The top level takes these keys:

| Key | Takes | Default |
| --- | --- | --- |
| `project` | what the codebase is made of: its [modules](#modules), its [test code](#tests) and the [rulesets](#rulesets) for all of it | required |
| `archetypes` | [archetypes](#archetypes) by name | none |
| `rulesets` | named [rulesets](#rulesets) that other rulesets extend | none |
| `plugins` | [custom rules](custom-rules.md)' files by namespace | none |
| `tsconfig` | a path, or a list of paths, relative to the config | `tsconfig.json` |

warp reads every file of the programs its `tsconfig` files make, except declaration files. For a solution-style
tsconfig, list each project config: `tsconfig: [tsconfig.app.json, tsconfig.node.json]`.

`project` takes `description`, `modules`, `provides`, `test` and `ruleset`.

The file is YAML 1.2, without anchors, aliases or merge keys. A misspelled key, name, rule or option stops the run with
an error that names it.

## Modules

Every boundary the config declares is a module, a key under some `modules:`. A module takes these keys:

| Key | Takes |
| --- | --- |
| `description` | what it is for. `warp model` prints it |
| `dir` or `files` | the folder it owns, or the files: a pattern or a list of them |
| `archetype` | the [archetype](#archetypes) that defines what is inside it |
| `dependencies` | what its files may import, see [Names](#names); on a module with `modules`, also a [fence](#fences) |
| `exposes` | what other modules may import from it, when that is less than everything, see [Reach](#reach) |
| `entry` | the one file other modules may import, in place of `exposes` |
| `public` | `true` when it is used from outside the project, see [Reach](#reach) |
| `modules` | the modules inside it, on a `dir` module only |
| `provides` | [groups](#groups): named lists of modules and packages |
| `archetypes` | [archetypes](#archetypes) for it and everything inside it |
| `test` | its [test code](#tests) |
| `ruleset` | the [rules](#rulesets) for it and everything inside it |

```yaml
project:
  modules:
    domain:
      description: The model of an order
      dir: src/domain
      exposes: { files: [order.ts] }
    adapters:
      dir: src/adapters
      dependencies: [domain, npm:zod]
      exposes: { files: [index.ts] }
      modules:
        db: { dir: db, dependencies: [domain] }
    main: { files: src/main.ts, dependencies: [adapters], public: true }
```

- `dir` owns a folder and everything below it that no deeper module claims. `files` owns the files its patterns match.
  In a pattern `*` stays in one folder, `**` crosses folders, and the rest is literal. Paths are relative to the module
  they are written in.
- When modules overlap, the most specific claims the file: the deepest `dir`, then the `files` pattern with the longest
  fixed ending, so `*.dom.ts` beats `*.ts`.
- A file in no module, or in a module with `modules` that matches none of them, is loose, and
  [`unclaimed-file`](../src/builtins/code/unclaimed-file/README.md) reports it.
- Each module names its own `dependencies`, whatever the module around it names. `db` above names `domain` itself.
- [`warp model`](cli.md) shows how warp reads the config. It names a folder module by its folder, and a files module by
  its folder and name, `src/api:main`. A files module directly under `project` is `(project):main`.

## Names

```yaml fragment
dependencies: [domain, ports.store, top.adapters, npm:zod, 'npm:@aws-sdk/*', 'node:*', 'virtual:pwa-register']
```

- A bare name is a sibling in the same `modules:`, or a module further up. The nearest wins.
- A dotted name is a module and one of its surfaces: `ports.store`. With `top.` it is a module at the top, for when a
  nearer one has the same name.
- `npm:x` is a package and its subpaths, `node:x` a Node built-in, and `virtual:x` a bundler's virtual module. `*` in a
  package matches any run of characters. Quote an entry that starts with `*` or holds `: `.
- A map gives an entry a local name, `{ rules: domain.rules }`, where it fills an archetype's [slot](#archetypes) or
  passes a [fence](#fences).

```yaml
project:
  modules:
    core: { dir: src/core }
    feat:
      dir: src/feat
      modules:
        core: { dir: core }
        api: { dir: api, dependencies: [core] }
        jobs: { dir: jobs, dependencies: [top.core] }
```

`api` reaches `src/feat/core`, the nearest `core`, and `jobs` reaches `src/core`.

Names stop at the edge of an [archetype](#archetypes) or a [fence](#fences): inside one, a module from outside comes in
only through the archetype's `requires` or the fence's `dependencies`, and `top.` is the top of that archetype or fence.

## Fences

A module that holds modules and names `dependencies` draws a fence: nothing inside it reaches outside except through
those entries. Each module inside still names the ones it uses.

```yaml
project:
  modules:
    domain:
      dir: src/domain
      exposes: [rules, model]
      modules:
        rules: { dir: rules }
        model: { dir: model }
    log: { dir: src/log }
    adapters:
      dir: src/adapters
      dependencies: [domain.rules, log, npm:pg]
      test: { dependencies: [npm:vitest] }
      modules:
        db: { dir: db, dependencies: [domain.rules, npm:pg] }
        jobs: { dir: jobs, dependencies: [log] }
```

```text
src/adapters/db/db.ts      src/adapters/db    reaches domain.rules and pg
src/adapters/jobs/jobs.ts  src/adapters/jobs  reaches log; naming domain.model here fails to load
```

- Modules inside name an entry as the fence writes it: `db` names `domain.rules`. A map entry goes by its key, so under
  `dependencies: { rules: domain.rules }` they write `rules`.
- A glob such as `'node:*'` lets out every package it matches. `dependencies: []` lets nothing out. Without
  `dependencies` there is no fence, and each module inside names what it reaches from outside.
- The fence holds the test code inside too. `test.dependencies` on the fenced module adds what only that test code may
  reach.
- A test module that holds test modules and names `dependencies` is a fence in the same way.
- [`dead-config`](../src/builtins/config/dead-config/README.md) reports an entry that nothing inside imports through.

## Groups

A group is a named list of modules and packages that several modules take together. `provides` declares groups on the
project, a folder module or an archetype. A module takes a group by naming it in its `dependencies`, or through an
archetype's `requires`. Being inside the module that provides it gives nothing.

```yaml
project:
  modules:
    domain: { dir: src/domain }
    project: { dir: src/project }
    engine:
      dir: src/engine
      provides: { base: [domain, project] }
      modules:
        main: { files: engine.ts, dependencies: [base, rename] }
        helpers: { dir: helpers }
        rename: { dir: rename, archetype: capability, dependencies: [base, helpers] }

archetypes:
  capability:
    requires: [base, helpers]
```

```text
src/engine/engine.ts         src/engine:main     reaches domain and project through base, and rename
src/engine/rename/rename.ts  src/engine/rename   reaches domain and project through base, and helpers
src/engine/helpers/text.ts   src/engine/helpers  reaches neither: it names no group
```

- A group holds modules and packages, named as in `dependencies` from where the group is written. A map names its
  entries, `{ core: domain }`, for the archetype slots they fill.
- `of`, `exposes`, a ruleset and a dotted name take a module, so name the module there and not its group.
- [`dead-config`](../src/builtins/config/dead-config/README.md) reports an entry that no module taking the group imports
  through.

## Archetypes

An archetype is a kind of module, such as a component, an adapter or a rule. It declares what is inside, what each
instance `requires` from outside, and what it exposes. Name it for the kind, such as `adapter`.

```yaml
project:
  modules:
    strings: { dir: src/strings }
    ui:
      dir: src/ui
      dependencies: [strings]
      exposes: [components]
      archetypes:
        component:
          marker: '{name}.dom.ts'
          requires: [strings]
          exposes: [render]
          modules:
            subcomponent: { dir: '*', archetype: component, dependencies: [strings] }
            logic: { files: '*.ts', dependencies: [strings] }
            render: { files: '{name}.dom.ts', dependencies: [logic, subcomponent.render] }
      modules:
        components: { dir: '*', archetype: component, dependencies: [strings] }
```

```text
src/ui/cart/cart.ts              src/ui/cart:logic
src/ui/cart/cart.dom.ts          src/ui/cart:render
src/ui/cart/badge/badge.dom.ts   src/ui/cart/badge:render, a component inside cart
```

An archetype takes a module's keys except `dir`, `files`, `archetype` and `dependencies`, plus these:

| Key | Takes |
| --- | --- |
| `requires` | its slots: the names it needs from where it is used, a name or a list of them |
| `marker` | a file that marks a folder as one of its instances, such as `'{name}.dom.ts'` |

**Using one**

- A module that uses an archetype gives `dir` and `archetype`, and fills every slot in its own `dependencies`. An entry
  fills the slot of the same name: `strings` fills `strings`. A map fills a slot from something with another name:
  `dependencies: { strings: copy, zod: npm:zod }`.
- An entry that fills no slot adds to what the instance's own files reach.
- Each entry of a [group](#groups) fills the slot of its name. When a slot has the group's own name, the whole group
  fills it instead, which [`requires-too-broad`](../src/builtins/config/requires-too-broad/README.md) reports.
- `dir: '*'` makes each matching folder an instance. With a `marker`, only folders that hold the file match: `cart/`
  holds `cart.dom.ts`, and `src/ui/icons/` without an `icons.dom.ts` is left out. The marker can be any file, such as
  `component.json`.

**Writing one**

- Inside, an archetype names only its own modules and its slots. Each module inside takes what its own `dependencies`
  name.
- `{name}` is the instance's folder name: `files: '{name}.dom.ts'` in `cart/` means `cart.dom.ts`.
- An archetype may use itself, so components nest as deep as the folders do: `subcomponent` finds `cart/badge`.
- An archetype with no modules of its own gives its `requires` to its own files, as `capability` does in
  [Groups](#groups).
- Write it under the top-level `archetypes:`, or under `archetypes:` on a module or another archetype, where it is in
  scope for that module and everything inside.

## Reach

A file reaches the rest of its own module, what the modules inside that one expose, and what its module's `dependencies`
name. Every other import of a project file is reported as
[`import-outside-reach`](../src/builtins/config/import-outside-reach/README.md).

What a module offers those that name it is its surface. By default that is every file it owns, and what the modules
inside it expose. To offer less:

| Write | The surface is |
| --- | --- |
| `exposes: { files: ['ports/*.ts'] }` | those of its files |
| `exposes: [render, driver]` | what those modules inside it expose. `ui` in a `dependencies` takes both, and `ui.render` one |
| `exposes: []` | nothing |
| `entry: index.ts` | that one file, which may re-export what the modules inside expose |

- A module inside an open module is open too. Give it `exposes: []` to keep it private, or list the others on the outer
  module.
- `exposes` narrows what other modules may import, whatever a file `export`s in TypeScript.
- An import is judged on the file its specifier names, so a barrel on a surface lets importers through to the files
  behind it. Type-only imports count.
- `public: true` marks a module used from outside the project, such as a command or the file that starts an app. Its
  reach stays the same. It tells [`dead-config`](../src/builtins/config/dead-config/README.md),
  [`unneeded-exposure`](../src/builtins/code/unneeded-exposure/README.md),
  [`dead-export`](../src/builtins/code/dead-export/README.md) and
  [`dead-method`](../src/builtins/code/dead-method/README.md) that its surface has users they can't see. The `entry` of a
  module directly under `project` is public without the mark. On a public `dir` module, also write
  `exposes` or `entry` to name the files used from outside:
  [`undeclared-public-surface`](../src/builtins/config/undeclared-public-surface/README.md) reports one that has neither.

```yaml
project:
  modules:
    lib: { dir: src, archetype: lib }
    scripts: { files: 'scripts/*.ts', dependencies: [lib] }

archetypes:
  lib:
    entry: index.ts
    modules:
      core: { dir: core }
      cli: { files: cli.ts, dependencies: [core] }
```

```text
src/index.ts       src, the entry: re-exports src/core, and is all that scripts/*.ts reach through lib
src/cli.ts         src:cli
src/core/order.ts  src/core, reached from outside src only through index.ts
```

A package import outside the importer's reach is reported as
[`package-outside-reach`](../src/builtins/config/package-outside-reach/README.md). A bare specifier that resolves to no
project file is a package import, named by its package: `@aws-sdk/client-s3/commands` is `npm:@aws-sdk/client-s3`, and
`fs/promises` is `node:fs`.

## Tests

The project, a folder module and an archetype can each have a `test:` block for their test code. On the project, the
block takes only `modules`, `provides` and `ruleset`. Tests of a files module are declared beside it, in the block of
the module around it.

| Key | Takes |
| --- | --- |
| `modules` | its test modules: test files, and the drivers, fixtures and DSLs they share. One marked [`inherited`](#inherited-test-modules) also goes to the modules below |
| `provides` | [groups](#groups) that only test code may take |
| `exposes` | the test modules that test code outside may import |
| `requires` | on an archetype, slots only its tests need |
| `dependencies` | on a use of an archetype, what fills its `test.requires`. On a [fenced](#fences) module, what only its test code may reach outside |
| `ruleset` | the [rules](#rulesets) for its test code |

```yaml
project:
  modules:
    domain: { dir: src/domain }
    pages: { dir: 'src/*', archetype: page, dependencies: [domain], test: { dependencies: [testing] } }
  test:
    provides: { testing: [fixtures.seeds, npm:vitest] }
    modules:
      fixtures:
        dir: src/test-helpers
        exposes: [seeds]
        modules:
          builders: { files: '*.builder.ts', dependencies: [domain] }
          seeds: { files: '*.seed.ts', dependencies: [builders, domain] }
      e2e:
        dir: e2e
        dependencies: [pages.render, pages.driver, testing]
        modules:
          journeys: { files: '*.dsl.ts', dependencies: [pages.render, pages.driver, testing] }

archetypes:
  page:
    marker: '{name}.dom.ts'
    requires: [domain]
    exposes: [render]
    modules:
      logic: { files: '*.ts', dependencies: [domain] }
      render: { files: '{name}.dom.ts', dependencies: [logic] }
    test:
      requires: [fixtures.seeds]
      exposes: [driver]
      modules:
        driver: { files: '*.driver.ts', of: [self] }
        tests: { files: '*.test.ts', of: [self], dependencies: [driver, fixtures.seeds, npm:vitest] }
```

```text
src/cart/cart.ts                   src/cart:logic
src/cart/cart.driver.ts            src/cart:driver
src/cart/cart.test.ts              src/cart:tests              reaches logic, render, the driver, the seeds and vitest
src/test-helpers/order.seed.ts     src/test-helpers:seeds      reaches the builders and domain
e2e/checkout.dsl.ts                e2e:journeys                reaches each page's render and driver, the seeds and vitest
e2e/checkout.test.ts               e2e                         reaches the journeys, each page's driver, the seeds and vitest
```

A test module has `dependencies` like any other, and `of`, which opens the modules it tests:

- `of: [self]` opens the module that declares the test block, and `of` can name any other module, as in `dependencies`
  or by its dotted path, such as `of: [pages.checkout]`. It gives the test every file directly in that module, and
  everything that module itself reaches.
- The project isn't a module, so a test module in its `test:` block names the modules it tests, or is
  [inherited](#inherited-test-modules).
- Opening a module leaves the private parts of the modules inside it closed. `cart.test.ts` reaches `logic` and `render`
  because both are open. If `logic` had `exposes: []`, the test would need `of: [self, logic]`.
- As in production, `dependencies` and `of` hold for the module that names them alone: `journeys` names `pages.driver`
  though `e2e` around it does too.

Production code can't import test code. Test code reaches another module's code in one of four ways:

| Written on | Grants | To |
| --- | --- | --- |
| a test module's `of` | every file directly in each module it names, and what that module reaches | that test module |
| a test module's `dependencies` | the surface, test surface included, of each module it names | that test module |
| a use's `test.dependencies` | the surface of each module it names that fills no `test.requires` | the test modules of that instance |
| a `test.exposes` | the named test modules | test code that reaches the module |

- Tests that share a helpers folder are two test modules side by side, the tests naming the helpers:

  ```yaml fragment
  test:
    modules:
      helpers: { dir: test-helpers }
      tests: { files: '*.test.ts', dependencies: [helpers] }
  ```
- A test surface passes up one module at a time. If `pages` sat inside a `ui` module, `ui` would pass the drivers on
  with `test: { exposes: [pages.driver] }`.
- A test module's `files` claim ahead of any production module. A `dir` test module owns its folder, so `journeys` sits
  inside `e2e`.
- A file is test code only when a test module claims it. Any other test file is judged as production code.
- An archetype that only test modules use holds test code. With a `test.exposes` and no `exposes`, it offers only what
  `test.exposes` lists, and `exposes: all` opens the rest.

### Inherited test modules

`inherited: true` on a test module gives a copy to each folder module, from the place it is declared downwards, so the
usual test module is written once.

```yaml
project:
  modules:
    domain: { dir: src/domain }
    billing: { dir: src/billing, dependencies: [domain] }
    db:
      dir: src/db
      dependencies: [domain]
      test: { modules: { testFiles: { dependencies: [npm:testcontainers] } } }
    ui:
      dir: src/ui
      modules:
        cart: { dir: cart }
        checkout: { dir: checkout, dependencies: [cart] }
      test:
        modules:
          driver: { dir: driver }
          testFiles: { inherited: true, dependencies: [driver] }
  test:
    provides: { testing: [fixtures, npm:vitest] }
    modules:
      fixtures: { dir: test/fixtures, dependencies: [domain] }
      testFiles: { inherited: true, files: '**/*.test.ts', of: [self], dependencies: [testing] }
```

```text
src/billing/invoice.test.ts  src/billing:testFiles  reaches billing and domain, the fixtures and vitest
src/db/orders.test.ts        src/db:testFiles       the same for db, and testcontainers
src/ui/cart/cart.test.ts     src/ui/cart:testFiles  reaches cart, the fixtures and vitest, and ui's driver
```

A module changes what it inherits with a test module of the same name. The line's keys
decide whether it adds or replaces, and how far the change goes:

| The line has | Effect |
| --- | --- |
| no `files` or `dir`, as in `db` and `ui` | adds its `of`, `dependencies` and `ruleset` to what the module inherits |
| `files` or `dir` | takes the place of what the module inherits |
| `inherited: true`, as in `ui` | the change also holds for every module below |
| no `inherited`, as in `db` | the change holds for that module alone. |

- The names in `of` and `dependencies` are looked up where the line is written, so `driver` is `ui`'s wherever the line
  is inherited. `self` is the module that inherits it. The name of another inherited test module means the inheriting
  module's own copy.
- An instance of an archetype inherits from the modules around it.
- `inherited: true` can't be combined with `dir` or `archetype`, because each module that inherits the line looks for
  files in its own folder.
- An inherited test module claims a test for the deepest folder module that holds it. A test module that is
  neither inherited nor named like an inherited one claims first, even from a module further up.
- For tests in a separate `test/` folder, write a test module in the project's `test:` block whose `of` names what they
  test:
  `domainTests: { files: 'test/domain/**/*.test.ts', of: [domain] }`.
- Tests of a files module belong to the folder module around it. To hold them to that files module, write a line in the
  folder module's `test:` block with `files` that match them and `of: [<the files module>]`.
- `warp model` shows the lines each copy comes from: `src/db:testFiles  1 test file, from project.testFiles + project.db.testFiles`.

Give each kind of test its own module when their limits differ. Here only integration tests may start the database:

```yaml fragment
modules:
  unit: { inherited: true, files: '**/*.test.ts', of: [self], dependencies: [npm:vitest] }
  integration:
    { inherited: true, files: '**/*.integration.test.ts', of: [self], dependencies: [npm:vitest, npm:testcontainers] }
```

`foo.integration.test.ts` matches both, and `integration` claims it because its fixed ending is longer. What a module adds
to `unit` applies to its unit tests alone.

## Rulesets

A ruleset turns rules on or off and sets their options. No rule runs until a ruleset turns it on. `ruleset:` on the
project, a module or an archetype applies to everything inside, and in a `test:` block to its test code. Each place
inside adds its own on top, as nested ESLint configs do.

Five of warp's rulesets turn on built-in rules, listed in [rules.md](rules.md). Most projects start from
`warp:boundaries`, `warp:cohesion` and `warp:coupling` on the project, and add `warp:exposure` to find what is more
visible than it needs to be. `warp:cohesion:opinionated` holds the stricter cohesion rules, and goes beside
`warp:cohesion`:

| Ruleset | Turns on the rules that check |
| --- | --- |
| `warp:boundaries` | that the module graph is the declared one: reach, cycles, loose files and dead config. |
| `warp:cohesion` | that each function, class, file and module holds one idea. |
| `warp:cohesion:opinionated` | that a function's statements all belong together. |
| `warp:coupling` | how many connections each module makes to and from others, and how many of a file's names have one other file as their only user. |
| `warp:exposure` | that nothing is more visible than its use needs, and that a module offers each name one way. |

The other three turn off the rules that misfire on one kind of code:

| Ruleset | Goes on | Turns off |
| --- | --- | --- |
| `warp:toolkit` | A module of independent helpers or values meant to be used everywhere, such as `strings` or design tokens. | `overshared-export`, `wide-interface`, `unrelated-file-parts`, `over-familiar-file`, `duplicated-join` |
| `warp:wiring` | A composition root, which imports from every area to put them together. | `too-many-dependencies`, `scattered-use` |
| `warp:test` | A `test:` block. | `unrelated-statements`, `complex-function` |

`warp:test` turns off the function measures because a `describe` callback nests every test of a file in one function.

```yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
    rules: { complex-function: { max: 15 } }
  test:
    ruleset: [warp:test]
  modules:
    domain: { dir: src/domain, archetype: layer }
    adapters: { dir: src/adapters, archetype: layer, ruleset: [legacy] }
    generated: { dir: src/generated, ruleset: off }

archetypes:
  layer:
    ruleset: { rules: { unrelated-file-parts: { maxLines: 200 } } }
    modules:
      src: { files: '**' }
    test:
      modules:
        tests:
          files: '**/*.test.ts'
          dependencies: [npm:vitest]
          ruleset: { rules: { unrelated-file-parts: { maxLines: 400 } } }

rulesets:
  legacy:
    rules: { complex-function: { max: 25 }, unrelated-file-parts: { maxLines: 500 } }
```

```text
src/domain/order.ts       every built-in rule, complex-function max 15, unrelated-file-parts maxLines 200
src/adapters/db.ts        the same, then legacy: complex-function max 25, unrelated-file-parts maxLines 500
src/adapters/db.test.ts   as db.ts, then warp:test, then unrelated-file-parts maxLines 400
src/generated/api.ts      no rules
```

**What a ruleset takes**

- `extends` lists the rulesets it starts from, in order: one of warp's, a plugin's as `namespace:name`, or one under the
  top-level `rulesets:`. `rules` holds settings by rule id, laid over them.
- A setting is `on`, `off` or the rule's options, which also turn it on. Plugin rules are `namespace/id`. `'*': off`
  turns off every rule the ruleset doesn't name.
- `ruleset: [warp:boundaries]` is short for `ruleset: { extends: [warp:boundaries] }`, and `ruleset: off` for
  `ruleset: { rules: off }`, which turns every rule off.
- Options that list modules, such as `ignore` on [`scattered-use`](../src/builtins/code/scattered-use/README.md), take
  [names](#names) as `dependencies` do, from where the ruleset is written: on an archetype or a module with `modules`,
  what the modules inside can name comes first. A ruleset under `rulesets:` can't hold them.

Name a ruleset under `rulesets:` to use the same settings in several places:

```yaml
plugins:
  shared: npm:@acme/warp-rules

rulesets:
  lint-rules: [warp:boundaries, warp:cohesion, warp:coupling, shared:recommended]
  strict: { rules: { complex-function: { max: 8 }, unrelated-file-parts: { maxLines: 150 } } }

project:
  ruleset: [lint-rules]
  modules:
    domain: { dir: src/domain, ruleset: [strict] }
    billing: { dir: src/billing, ruleset: [strict] }
    scripts: { dir: scripts }
```

**Which setting wins**

- warp lays the rulesets from the project down to the file's module, the archetype's before the one on the module that
  uses it. The last to set a rule decides, and its options merge into the ones inherited.
- A rule turned off keeps the options it inherited, so a module further in turns it back on with them:

```yaml
project:
  ruleset: { extends: [warp:boundaries, warp:cohesion, warp:coupling], rules: { unrelated-file-parts: { maxLines: 200 } } }
  modules:
    legacy:
      dir: src/legacy
      ruleset: off
      modules:
        billing: { dir: billing, ruleset: { rules: { unrelated-file-parts: on } } }
```

```text
src/legacy/old.ts           no rules
src/legacy/billing/pay.ts   unrelated-file-parts alone, maxLines 200
```

- A test file takes every production ruleset from the project down to the module it tests, then every test block's from
  the project down, then its test module's own. So `unrelated-statements` stays off for `db.test.ts` above even if
  `adapters` turned it on.
- `warp model --rules` shows what each module changes, and `--json` every module's settings.

## Plugins

```yaml
plugins:
  wt: ./rules/index.ts
  shared: npm:@acme/warp-rules

project:
  ruleset: [warp:boundaries, warp:cohesion, warp:coupling, shared:recommended]
  modules:
    src: { files: '**', ruleset: { rules: { wt/no-ports-through-application: on } } }
```

Each namespace names a file or package of custom rules, which warp runs as code ([SECURITY.md](../SECURITY.md) says what
that means). Its rules run only where a ruleset turns them on, and it can offer rulesets, such as `shared:recommended`.
[custom-rules.md](custom-rules.md) covers writing one.
