# 3. Which parser warp analyses code with

Assessed: 2026-12-12

## Context

What reads a project's TypeScript and gives warp the facts its rules judge?

- **Symbols across files.** Rules count which names other modules import and which members they use, through
  re-exports and aliases, so analysis needs a checker that resolves a name to its declaration, beyond a syntax tree.
- **The project's own resolution.** An import must resolve to the file the project's compiler would pick, under the
  project's `tsconfig.json`, or warp judges edges the project does not have.
- **Speed per edit.** `warp diff` runs after each edit ([vision](../vision.md#what-warp-is-for)), so analysis sits in
  the loop of every agent's change.
- **Ships to users.** The parser is a runtime dependency, installed into every project that uses warp.

## Options considered

| Option | Symbols across files | The project's own resolution | Speed per edit | Ships to users |
| --- | --- | --- | --- | --- |
| TypeScript 7.1 API (`typescript/sync`) | The checker resolves names and aliases | The project's compiler | The native compiler, in a child process | `typescript`, a beta |
| TypeScript's JavaScript API, directly or through ts-morph | The checker resolves names and aliases | The project's compiler | The JavaScript compiler, several times slower than the native one ([TypeScript](https://devblogs.microsoft.com/typescript/typescript-native-port/)) | `typescript` 6, plus ts-morph if used |
| oxc's parser and resolver | A syntax tree only: following names through re-exports and members is warp's to write | A separate resolver, configured to match the project | Native | oxc's packages |

## Decision

warp analyses code with the TypeScript 7.1 API, through `typescript/sync`, pinned to one version. The analysis sits
behind the analyzer port in `src/app/ports.ts`, so the rules read the facts the adapter produces.

Symbols across files and the project's own resolution decided it against oxc, and speed per edit decided it against
the JavaScript API.

## Consequences

warp resolves imports and names exactly as the project's compiler does, and its analysis runs at the native
compiler's speed. warp runs on a beta compiler, and each upgrade can change the API under the analysis adapter.
`typescript` is warp's largest runtime dependency. Tools that still read TypeScript through the JavaScript API, such as
Stryker, need a TypeScript of their own ([Dependencies](../../CONTRIBUTING.md#dependencies)).

## Holds while

- Checked: rules read checker symbols with aliases resolved
  ([exports.ts](../../src/adapters/analysis/declarations/exports.ts)). Wrong if every rule's facts could come from
  syntax and resolution alone, which brings oxc back.
- Assumed: the 7.1 API stays close enough between versions that an upgrade touches only the analysis adapter. Wrong if
  an upgrade breaks the analysis in ways the adapter cannot absorb.
- Decided: `warp diff` runs after each edit ([vision](../vision.md#what-warp-is-for)). Wrong if the vision moves
  checking out of the edit loop.
