# Contributing

## Checks

Every task runs through `./do`, and `./do` alone lists them. `./do check` is the one local check, and CI runs the
same. `./do test --project unit` (or `integration`, `e2e`) runs one test tier.

## Docs

`./do docs` checks each page's links and headers. `src/docExamples.integration.test.ts` loads each `yaml` block and
type-checks each `ts` block against warp's API, so a block that is only part of a config or of a user's code is marked
`yaml fragment` or `ts fragment`.

## Running a clone

To try a change on another project, link the CLI from a clone. Run `pnpm setup` first if pnpm has no global bin
directory, and `pnpm build` again after each pull, since the linked command runs the built `dist/`:

```sh
cd ~/src/warp   # wherever the clone is
pnpm install
pnpm build
pnpm link --global   # puts `warp` on your PATH
```

Or link it into one project as its dev dependency: `pnpm add -D link:~/src/warp`.

## Compiler

Analysis uses the TypeScript 7.1 API (`typescript/sync`), which runs the native compiler in a child process and gives
the AST, module resolution and checker symbols with alias resolution. It is pinned to `7.1.0-beta`. Each file's
identifiers are resolved in one batched checker call.

## Dependencies

Every runtime dependency ships to warp's users, and a compromised one reaches them, so a new one gets a decision
record. `./do add` audits a resolution before installing it, and `pnpm-workspace.yaml` holds the supply-chain
settings:

- `minimumReleaseAge: 4320` waits three days, the span Renovate waits, so a release withdrawn as compromised never
  reaches a machine ([pnpm](https://pnpm.io/settings/dependency-resolution#minimumreleaseage)).
- `trustPolicy: no-downgrade` refuses a release weaker in publisher trust than an earlier one, which is what a
  hijacked account publishing looks like ([pnpm](https://pnpm.io/settings/dependency-resolution#trustpolicy)).
- `engineStrict: true` refuses a Node outside `engines`, so every machine runs the version in `.node-version`.
- `peerDependencyRules` accepts any `vite`, because Vite+'s core carries its own version number, outside the ranges
  other packages ask for ([pnpm](https://pnpm.io/settings/peer-dependencies#peerdependencyrules)).
- `packageExtensions` gives Stryker a TypeScript 6 of its own. Its tsconfig rewrite reads TypeScript through the
  compiler's JavaScript API, which 7 replaced ([pnpm](https://pnpm.io/settings#packageextensions)).

## Tests and mutation

`vite.config.ts` sets the three test tiers by file name: unit `*.test.ts`, integration `*.integration.test.ts`, and e2e
`e2e/` with `do.test.ts`. The integration tier resolves `@yearofthedan/warp` to `src/index.ts`, as the plugin loader does, so it can
load the fixtures' custom rules; `tsconfig.json` maps it the same way for type checks.
`do.test.ts` runs each `./do` script's shell suite against a stubbed copy of the repo, in the e2e tier.

### Scenarios

A scenario is a file, `scenarios/<what it shows>.approved.md`, beside the code whose behaviour it shows: a `Rule:`
line, a block per project file with its path after the language (`ts src/order.ts`), at least `warp.yaml`, then an `sh`
block holding one `warp` command, run from the project folder or, after `cd <folder> &&`, from a folder in it. A `text`
block without a path is left as it is. `e2e/scenarios.test.ts` writes the files to an empty folder, adds a
`tsconfig.json` unless the scenario gives one, runs the command, and compares the whole file with what it would print:
blocks for `stdout` and `stderr` when they have output, and `exit` when it is not 0. The folder's path prints as
`<project>`.

A scenario checks all of warp's output, so a new or changed message fails until someone has read it. `./do approve
<file>...` runs the named files and writes what warp printed into them; a new scenario is written up to its `sh` block
and approved. Each page in `docs/examples/` is a scenario too: its prose sits between the blocks, and what warp
printed follows its `sh` block. A case the output cannot show, such as a cache or a git history, stays a test in `e2e/`.

Stryker mutates the unit-tested core: the model, its rules, the reporters, `src/app/diff.ts` and `src/app/loosening.ts`, which run on
in-memory facts. Analysis, config loading, git and the CLI read the disk and spawn processes, too slow to run once
per mutant, so the integration and e2e tiers cover them. `stryker.vitest.config.ts` runs the unit tier alone.

`./do check` ends with `./do mutate-changed`, which mutates only the lines changed since the branch left `origin/main`,
uncommitted edits and new files included, in the files `stryker.config.mjs` lists. It fails when the unit tests catch
under 80% of those mutants, and prints the ones they missed. One missed mutant never fails it, because on a change with
four mutants or fewer a single miss is already under 80%. It keeps no results between runs, so it leaves alone the
incremental file `./do mutate` reuses.

`./do coverage` reports how much of `src/` the warp processes spawned by the e2e tier and the scenarios run. It runs
them under c8, which collects V8 coverage from every child process; tests that run inside Vitest are not counted.

## CI

- `ci.yml` fetches the base branch on a pull request, because `./do audit` compares the lockfile with the base's,
  `./do mutate-changed` compares the source with it, and a one-commit checkout has none. On `main` both compare the
  commit with itself, so the audit only warns and no mutant runs: for a change pushed to `main`, the `./do check` run
  before the push is what refuses a new advisory or untested lines.
- `mutate.yml` mutates every file Stryker covers, where `./do check` mutates only the changed lines, so it catches a
  change that leaves other code less well tested. It runs on `main` as well as on pull requests: a pull request's cache
  is scoped to its own merge ref, so only a run on `main` seeds the next pull request's
  ([GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching#restrictions-for-accessing-a-cache)).
  The cache key hashes every file Stryker reads besides the mutated ones, because an incremental run reuses results
  whatever changes in them ([Stryker](https://stryker-mutator.io/docs/stryker-js/incremental)). The cache is saved
  in its own step, since the cache action saves only on success and a failing run's results are worth keeping, and
  the report is uploaded on failure, since it says which mutants survived.
- `release.yml` publishes through npm trusted publishing: the registry trusts the workflow's OIDC token, so no npm
  token is stored ([npm](https://docs.npmjs.com/trusted-publishers)). One job installs, builds and packs with no
  token, and the publish job, the only one that can mint the OIDC token, runs no checkout, install or package
  script: a dependency compromised at build time can't publish.
- Each action is pinned to a commit, with its version in a trailing `# v1.2.3` that Renovate keeps in step.
