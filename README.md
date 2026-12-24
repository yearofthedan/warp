# warp

warp checks a TypeScript codebase against a declared model of its modules. A `warp.yaml` states the kinds of module and
what each may use, and warp reports the code that steps outside it:

- imports outside a module's reach, including packages it doesn't list.
- imports and re-exports that go around a module's surface.
- import loops between files and between modules.
- files, classes and functions that are too large or too tangled to follow.
- parts of the config that the code no longer uses.

`warp check` judges the whole codebase, for CI. `warp diff` reports only what a change made new or worse, so it can run
after every edit of a coding agent.

## Quick start

warp needs Node 26 or later. Add it to the project as a dev dependency:

```sh
pnpm add -D @yearofthedan/warp
```

Put a `warp.yaml` next to the project's `tsconfig.json`. This one makes each part of the project a module, says what
each may import, and lets each module's tests import what that module may, and vitest. [Getting
started](docs/getting-started.md) builds it step by step.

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

Then check it, and after an edit, see what the edit broke:

```sh
pnpm exec warp check      # every finding in the working tree, for CI
pnpm exec warp diff HEAD  # only what changed since the last commit made new or worse
```

```text
new: src/utils/slug.ts:1 [import-outside-reach] src/utils/slug.ts (project.utils src/utils) imports src/db/client.ts (project.db src/db), which is outside utils's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add db to project.utils.dependencies (warp.yaml:4).
```

## Read next

Set it up:

- [Getting started](docs/getting-started.md): from the design you want to a first `warp diff`.
- [Agents and CI](docs/agents-and-ci.md): running warp after each edit by Claude Code or omp, and on pull requests.
- [Other tools](docs/other-tools.md): how warp differs from dependency-cruiser, eslint-plugin-boundaries, Sheriff,
  knip, fallow, archy and Sonargraph, and how to move a dependency-cruiser config.

Write a good config:

- [What a good warp.yaml looks like](docs/good-config.md): what belongs in it, and the smells to look for.
- Worked examples: [hexagonal](docs/examples/hexagonal.md), [UI components](docs/examples/ui-components.md), [one folder
  per feature](docs/examples/feature-folders.md) and a [modular monolith](docs/examples/modular-monolith.md).
- [Fixing findings](docs/fixing-findings.md): whether to change the code or the config.

Look something up:

- [Config](docs/config.md), [CLI](docs/cli.md) and [rules](docs/rules.md): every option, command and rule.
- [Concepts](docs/concepts.md): what each of warp's terms means.
- [Vision](docs/vision.md): what warp is for and the principles behind its design.

## Limits

warp follows `import`, `export … from`, `import x = require()`, `import()`, `require()` and `import('…')` types whose
path is written out. A path computed at runtime, such as `` import(`./${name}.ts`) ``, goes unchecked.
