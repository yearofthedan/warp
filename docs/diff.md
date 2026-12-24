# Diff

**Audience:** anyone reading `warp diff` output, or wiring it into an edit hook.
**Purpose:** how `diff` decides that a finding is new or worse, what it compares with, and what it caches.

`warp diff` reports the findings a change made **new** or **worse**. The findings already there are the **baseline**,
and `diff` leaves them out, so you can [work through those](fixing-findings.md) one at a time.

## What it compares

| Command | Base | Head |
| --- | --- | --- |
| `warp diff HEAD` | the last commit | the working tree |
| `warp diff main..feature` | `main` | `feature` |
| `warp diff main...` | where the working tree's branch left `main` | the working tree |
| `warp diff main...feature` | where `feature` left `main` | `feature` |
| `warp diff HEAD --since-last-run` | the working tree at the last run with the flag | the working tree |

Both sides are checked with the working tree's config, so only code changes make a finding new or worse. A base where
the project's tsconfig doesn't exist yet has no findings.

`diff` reads a commit by laying its files over the working tree, without checking it out. Files that git ignores, such as
`node_modules` and generated code, come from the working tree on both sides.

`diff HEAD` measures uncommitted changes, so each commit starts a new baseline. `diff main...` measures the whole
branch.

## New and worse

Every finding has a **key** that identifies it across commits, and a **value** that measures it:

```text
key    import-outside-reach:src/utils/slug.ts->src/db/client.ts
value  1   (the number of names imported)
```

- A finding is **new** when the base has no finding with its key, or with any of its `parts`.
- A finding is **worse** when its value is higher than the base's, shown as `worse (was N)`.
- A loop lists the pairs of modules or files it links as `parts`. A loop that gains a module is worse, and one that
  loses a module is neither new nor worse.
- A finding that can be fixed in more than one place lists the places as `sites`. A new or worse one is shown at the
  first site on a line the change added, so a loop is reported at the import that closed it.

Function findings are keyed by the function's name. A callback is named after its call and a string first argument, such
as `<callback to it("saves an order")>`, and functions that still share a name get `#2`, `#3` in order. A finding in a
renamed file or function is new.

## Loosened settings

Since both sides use the working tree's config, a change that loosens a rule hides its findings on both. `diff` shows
the loosened setting together with the findings it hides.

A rule setting is **loosened** when the config at the base had it stricter for a module: the rule was on and is now off,
a number such as `max` or `maxLines` went up, or a list such as `ignore` gained an entry. Modules are matched by id.
`diff` checks the head again with each loosened setting as it was at the base, and reports each finding that check adds
as `loosened`, with the change that hides it:

```text
loosened: src/app/handle.ts:12 [complex-function] Function grade in src/app/handle.ts:12 has cognitive complexity 10 (limit 4). ... (complex-function max 4 → 20 at src/app)

0 new findings, 0 worsened, 0 resolved, 1 loosened.
```

- Loosening is a config change a project may make, so a loosened finding doesn't count for `--fail`.
- The base's config is read from the base commit. A base without one, or with one this warp can't load, reports none.

## Since the last run

`warp diff HEAD --since-last-run` compares the working tree with its findings at the previous run with the flag. A hook
that runs it after every edit reports each new or worse finding once, after the edit that made it.

- The first run, and the first after `HEAD` moves (a commit, a pull or a branch switch), compares with the base, `HEAD`
  here.
- A change made between two runs, by anyone, is reported at the second run, so an agent may see a finding its own edit
  did not cause.
- A loosened finding is reported once, at the first run that sees it.
- The last run is kept for each working tree and config.

## Cache

warp keeps its cache in `.git/warp-cache/`, and runs without one outside a git repository. Deleting the folder starts
fresh.

- **Facts.** A run after you edit a source file analyses that file and any that depend on its code, such as a class that
  inherits a method you edited. When the edit changes something other files can see, such as an export, a type it uses
  or what a function returns, the run also analyses every file that imports it, directly or through others, or that uses
  a global type built from it. In a JavaScript file, every edit counts as a change other files can see. A change to a
  `.d.ts` file, or to a global type (one in a `declare global` or `declare module` block, or in a file with no imports
  or exports), redoes every file.
- **Findings.** The base's findings are kept by commit, config and warp version, so later runs against the same base
  analyse only the head. Entries unread for 30 days are deleted.
