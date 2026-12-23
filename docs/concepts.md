# Concepts

**Audience:** anyone, person or agent, who meets one of warp's terms and wants its meaning.
**Purpose:** each term in a sentence or two, with a link to the page that covers it.

The examples use this config, for the project in [getting-started.md](getting-started.md):

```yaml
project:
  ruleset: [warp:boundaries, warp:cohesion, warp:coupling]
  modules:
    utils: { dir: src/utils }
    lib: { dir: src/lib }
    db: { dir: src/db }
    api: { dir: src/api, dependencies: [db, lib, utils, npm:zod] }
    main: { files: src/index.ts, dependencies: [api], public: true }
  test:
    ruleset: [warp:test]
    modules:
      tests: { inherited: true, files: '**/*.test.ts', of: [self], dependencies: [npm:vitest] }
```

## Structure

### Config

The `warp.yaml` beside the project's tsconfig. It declares the modules, what each may use, and the rulesets that judge
them. [config.md](config.md) is its reference.

### Project

What the config describes: the modules, the test code and the rulesets for all of them, declared under `project:`. It
isn't a module itself, so `self` and `dependencies` don't apply to it. See [config.md](config.md).

### Module

A boundary warp checks imports across, declared as a key under `modules:`. A **folder module** has `dir` and owns a
folder, such as `api`. A **files module** has `files` and owns some of a folder's files, such as `main`. See
[config.md](config.md#modules).

### Archetype

A kind of module, such as a component or an adapter, declared once. Each module that names it with `archetype:` is an
**instance**. See [config.md](config.md#archetypes).

### Loose file

A file that no module claims, in the project or in a folder that has modules. Without the `lib` module,
`src/lib/format.ts` would be loose, and [`unclaimed-file`](../src/builtins/code/unclaimed-file/README.md) would report
it.

### Model

The modules and files warp finds from the config and the file system, before any rule runs. `warp model` prints it.

## What a file may import

### Dependencies

What a module's files may import from outside it, and the only permission there is: other modules, and packages as
`npm:` or `node:` entries. `lib` names none, so its files import only each other.

### Reach

Everything one file may import: the rest of its module, and what its module's `dependencies` name. `src/api/orders.ts`
reaches `db`, `lib`, `utils` and zod. See [config.md](config.md#reach).

### Exposes and surface

A module's **surface** is what it offers the modules that name it: every file it owns and what the modules inside it
expose, unless its `exposes` or `entry` names less. With `exposes: { files: [client.ts] }`, `db` would offer `client.ts`
alone. See [config.md](config.md#reach).

### Public module

A module used from outside the project, marked `public: true`, such as a command, a library's API or `main`, which
starts the app. The mark tells warp that nothing inside the project has to import it. See [config.md](config.md#reach).

### Entry

A folder module's one way in, declared with `entry: index.ts` in place of `exposes`.

### Barrel

A file whose job is to re-export others.

### Requires

The **slots** an archetype needs filled from outside. Each module that uses it fills them in its own `dependencies`. See
[config.md](config.md#archetypes).

### Fence

The `dependencies` of a module that holds modules: nothing inside reaches outside except through them. See
[config.md](config.md#fences).

### Group

A named list of modules and packages that several modules take together, declared with `provides`. See
[config.md](config.md#groups).

## Tests

### Test module

A module of test code, declared under `test: { modules }`: test files, and the drivers, fixtures and DSLs they share.
Its `of` opens the modules it tests, `self` being the module that declares it, and only test code may import it. See
[config.md](config.md#tests).

### Inherited test module

A test module with `inherited: true`. Each folder module, from the place it is declared downwards, gets its own copy, in
which `self` is that module. See [config.md](config.md#inherited-test-modules).

### Test surface

What a module offers tests outside it, declared with `test: { exposes }`, such as a component's driver for an end-to-end
test. See [config.md](config.md#tests).

## Checking

### Rule

A check that returns findings. [rules.md](rules.md) lists the built-in ones, and a project can add its own as [custom
rules](custom-rules.md).

### Ruleset

Which rules judge a module and everything inside it, and how strictly. See [config.md](config.md#rulesets).

### Finding

One thing a rule reports, at a file and line. Its **key** identifies it across commits, and its **value** measures it.
See [rules.md](rules.md#findings).

### Diff and baseline

`warp diff` reports the findings a change made **new** or **worse**. The findings already there are the **baseline**,
which it leaves out. See [diff.md](diff.md).
