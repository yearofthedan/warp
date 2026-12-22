# warp

warp checks a TypeScript codebase against a declared model of its modules. A `warp.yaml` states the kinds of module
and what each may use, and warp reports the code that steps outside it:

- imports outside a module's reach, including packages it doesn't list.
- imports and re-exports that go around a module's surface.
- import loops between files and between modules.
- files, classes and functions that are too large or too tangled to follow.
- parts of the config that the code no longer uses.

`warp check` judges the whole codebase, for CI. `warp diff` reports only what a change made new or worse, so it can
run after every edit of a coding agent.

## Quick start

warp needs Node 26 or later. Add it to the project as a dev dependency:

```sh
pnpm add -D @yearofthedan/warp
```

A simple example: each folder under `src/` plays a different part, so each is a module whose `dependencies` say what
it is meant to use, and a `test:` block claims the test files. Folders that play the same part can [share one
declaration](docs/good-config.md#state-the-rule-for-a-kind-and-name-only-the-exceptions). Each module's `exposes`
names the files other modules may import; without it, they may import every file the module owns. `public: true` on
`main` says it is used from outside the project, so nothing inside has to import it. Put this in a `warp.yaml` next to
the project's `tsconfig.json`:

```yaml
root:
  ruleset: [warp:boundaries, warp:cohesion, warp:coupling]
  modules:
    utils: { dir: src/utils, exposes: { files: [slug.ts] } }
    db: { dir: src/db, exposes: { files: [client.ts] } }
    lib: { dir: src/lib, exposes: { files: [format.ts] } }
    api: { dir: src/api, dependencies: [db, lib, utils, npm:zod], exposes: { files: [orders.ts] } }
    main: { files: src/index.ts, dependencies: [api], public: true }
  test:
    modules:
      tests: { files: 'src/**/*.test.ts', of: [self], dependencies: [npm:vitest], ruleset: [warp:test] }
```

Then check it, and after an edit, see what the edit broke:

```sh
pnpm exec warp check      # every finding in the working tree, for CI
pnpm exec warp diff HEAD  # what changed since the last commit made new or worse, for an edit hook
```

```text
new: src/utils/slug.ts:1 [import-outside-reach] src/utils/slug.ts (root.utils src/utils) imports src/db/client.ts (root.db src/db), which is outside utils's reach. Add db to root.utils.dependencies (warp.yaml:4), or move the code.
```

## Read next

- [Vision](docs/vision.md): what warp is for and the principles behind its design.
- [Getting started](docs/getting-started.md): from the design you want to a clean `warp check` and a first `diff`,
  step by step.
- [Fixing findings](docs/fixing-findings.md): how to read a finding and decide between changing the code and changing
  the config.
- [What a good warp.yaml looks like](docs/good-config.md): what belongs in the config, and the smells to look for.
- [Concepts](docs/concepts.md): what each of warp's terms means.
- [Config](docs/config.md) and [CLI](docs/cli.md): the reference for each.
- [Rules](docs/rules.md): every rule warp checks, each with its page.
- [Agents and CI](docs/agents-and-ci.md): running warp after each edit of Claude Code or omp, and on pull requests.
- [Other tools](docs/other-tools.md): where warp differs from dependency-cruiser, eslint-plugin-boundaries, Sheriff and knip, and moving a dependency-cruiser config.
- [Hexagonal layout](docs/examples/hexagonal.md): a stricter config, for ports and adapters.
- [UI components](docs/examples/ui-components.md): one archetype for every component, nested as deep as the folders.
- [One folder per feature](docs/examples/feature-folders.md): each feature reached only through its entry, with shared helpers beside them.
- [Modular monolith](docs/examples/modular-monolith.md): one rule for every business area, and one area granted the use of another.

## Limits

- warp follows `import`, `export … from`, `import x = require()`, `import()`, `require()` and `import('…')` types
  when the specifier is a string literal, a template literal without `${}` included. A specifier computed at runtime,
  such as `import(name)` or `` import(`./${name}.ts`) ``, goes unchecked.
