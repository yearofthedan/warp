# 1. Which tools check, test and build warp

Assessed: 2026-12-12

## Context

Which tools format, lint, type-check, test and build warp?

- **One compiler.** warp analyses code with the TypeScript 7.1 API ([record 3](0003-which-parser-warp-analyses-code-with.md)).
  The type check and the build must use that same compiler, so what passes the check is what warp runs.
- **Agents copy.** Agents write most of the code: every extra config and command is another pattern to copy wrongly.
- **Keeping in step.** Tools released separately are upgraded separately, and one can break another.
- **One pattern across projects.** [working title](https://github.com/yearofthedan/working-title) runs Vite+, so a
  person or agent moving between the two projects meets one toolchain.

## Options considered

| Option | One compiler | Agents copy | Keeping in step | One pattern across projects |
| --- | --- | --- | --- | --- |
| Vite+ for format, lint and tests; the pinned `tsc` for types and build | 7.1 for analysis, types and build | One config, one command | One version for the tools, one for TypeScript | Shared with working title |
| Vite+ including its bundled type check and build | Vite+'s own TypeScript beside the pinned one | One config | One version, but two compilers | Shared with working title |
| Biome, Vitest and a hook manager | 7.1 for analysis, types and build | Three configs | Three versions | Its own |

## Decision

Vite+ formats, lints and tests warp and installs the git hooks, from one config. The pinned `typescript` type-checks
and builds, with no bundler, and Vite+'s own type check and type-aware lint stay off.

One compiler decided it, with agents copy and keeping in step deciding against Biome. Vite+'s bundled check would
judge the code with a second, older compiler than the one warp runs.

## Consequences

`./do check` is the one local check. Lint runs without type information while Vite+'s TypeScript lags the pinned one.
Upgrades move the format, lint and test tools at once, and TypeScript on its own. Leaving Vite+ means rewriting the
lint config and each test's imports.

## Holds while

- Decided: analysis uses the TypeScript 7.1 API ([record 3](0003-which-parser-warp-analyses-code-with.md)). Wrong if
  that record changes the compiler.
- Checked: Vite+ bundles a TypeScript older than 7.1 ([vite.config.ts](../../vite.config.ts)). Wrong once it bundles
  the version warp pins, which makes its type check an option again.
- Checked: working title runs Vite+. Wrong if it moves off it.
- Assumed: one config and one version save more than leaving Vite+ would cost. Wrong if upgrading Vite+ breaks checks
  more often than separate tools would.
