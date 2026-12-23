# Contributing

## Checks

Every task runs through `./do`, and `./do` alone lists them. `./do check` is the one local check, and CI runs the same.
`./do test --project unit` (or `integration`, `e2e`) runs one test tier.

## Docs

`./do docs` checks that each page opens with a title, its Audience and its Purpose, and that no page links into
`AGENTS.md`. `src/docExamples.integration.test.ts` loads each `yaml` block and type-checks each `ts` block. Mark a block
that is only part of a config or of a user's code `yaml fragment` or `ts fragment`. Check links yourself when you rename
a page or a heading.

## Running a clone

To try a change on another project, link the CLI from a clone. Run `pnpm setup` first if pnpm has no global bin
directory:

```sh
cd ~/src/warp   # wherever the clone is
pnpm install
pnpm build
pnpm link --global   # puts `warp` on your PATH
```

Or link it into one project as its dev dependency: `pnpm add -D link:~/src/warp`. The linked command runs the built
`dist/`, so run `pnpm build` again after each change.
When the project's `package.json` asks for a version other than the clone's, the
[version check](docs/cli.md#version-check) stops a globally linked `warp`, so use the `link:` form, which it lets run.

## Compiler

Analysis uses the TypeScript 7.1 API, pinned to one version. [Record
3](docs/adr/0003-which-parser-warp-analyses-code-with.md) says why.

## Dependencies

A new runtime dependency gets a [decision record](docs/adr/README.md), since every one ships to warp's users. Add any
dependency with `./do add`, which audits what it brings in first. `pnpm-workspace.yaml` holds the supply-chain settings:

- `minimumReleaseAge` waits three days, so a release withdrawn as compromised never reaches a machine
  ([pnpm](https://pnpm.io/settings/dependency-resolution#minimumreleaseage)). Renovate waits as long.
- `trustPolicy: no-downgrade` refuses a release weaker in publisher trust than an earlier one, which is what a hijacked
  account publishing looks like ([pnpm](https://pnpm.io/settings/dependency-resolution#trustpolicy)).
- `engineStrict: true` refuses a Node older than `package.json` allows.
- `peerDependencyRules` accepts any `vite`, because Vite+'s core has version numbers outside the ranges other packages
  ask for ([pnpm](https://pnpm.io/settings/peer-dependencies#peerdependencyrules)).
- `packageExtensions` gives Stryker a TypeScript 6, because it uses the JavaScript API that 7 replaced
  ([pnpm](https://pnpm.io/settings#packageextensions)).

## Tests

A file's name puts it in a tier, set in `vite.config.ts`:

| Tier | Files | For |
| --- | --- | --- |
| unit | `*.test.ts` | the model, the rules, the reporters and `diff`, on facts in memory |
| integration | `*.integration.test.ts` | analysis, config loading and git, which read the disk |
| e2e | `e2e/` and `do.test.ts` | the `warp` command, and the `./do` scripts |

The integration tier reads `@yearofthedan/warp` as `src/index.ts`, so it can load the custom rules in `fixtures/`.

### Scenarios

A scenario shows one behaviour of warp in a file, `scenarios/<what it shows>.approved.md`, beside the code. It holds:

1. A `Rule:` line.
2. A block for each project file, with its path after the language: `ts src/order.ts`. It needs at least a `warp.yaml`,
   and gets a `tsconfig.json` if you leave it out.
3. An `sh` block with one `warp` command. Start it with `cd <folder> &&` to run it from a folder in the project.
4. What warp printed: `stdout`, `stderr`, and `exit` when it isn't 0. The project folder prints as `<project>`.

To write one, stop at the `sh` block and run `./do approve <file>`, which fills in the rest. The test compares the whole
output, so a changed message fails until you approve it again. Read the difference before you commit it.

Each page in `docs/examples/` is a scenario too, with prose between the blocks. Test what the output can't show, such as
a cache or a git history, in `e2e/`.

### Mutation

`./do check` ends with `./do mutate-changed`, which mutates the lines you changed since `origin/main`. It fails when the
unit tests miss two or more mutants and catch under 80%. It prints the ones they missed: add a test for what each one
changes. `./do mutate` runs every file listed in `stryker.files-outside-cache-key.mjs`.

`./do coverage` reports how much of `src/` runs in the `warp` processes that the e2e tier and the scenarios start.

## CI

- `ci.yml` runs `./do check`. On `main` it has no earlier commit to compare with, so the audit only warns and no mutant
  runs. For a change pushed to `main`, your own `./do check` is what refuses a new advisory or untested lines.
- `mutate.yml` mutates every file Stryker covers, to catch a change that leaves other code less well tested. It also
  runs on `main`, because a pull request's own cache isn't visible to the next one, and `main`'s is
  ([GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching#restrictions-for-accessing-a-cache)).
  Its cache key has to hash every file Stryker reads except the mutated files and `stryker.files-outside-cache-key.mjs`,
  which lists them, or a run reuses old results
  ([Stryker](https://stryker-mutator.io/docs/stryker-js/incremental)). When you take a file off that list, rename the
  `mutation-` prefix everywhere in `mutate.yml`, to `mutation-2-` for example: Stryker keeps a file's old results in the
  score after it leaves the list.
- `release.yml` publishes through [npm trusted publishing](https://docs.npmjs.com/trusted-publishers). Keep installs,
  builds and scripts out of the publish job: it can mint the OIDC token, so a compromised dependency there could
  publish.
- Pin each action to a commit, with its version in a trailing `# v1.2.3` that Renovate updates.
