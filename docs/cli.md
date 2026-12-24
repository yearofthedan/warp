# CLI

**Audience:** anyone running warp from a shell, a hook or CI.
**Purpose:** warp's commands, flags, reporters and exit codes.

```sh
warp check                 # every finding in the working tree: CI and the project's check script
warp diff HEAD             # new or worse findings in the working tree since HEAD: an agent's edit hook
warp diff main..feature    # new or worse findings between two refs
warp diff main...          # new or worse findings since the working tree's branch left main
warp model                 # the modules the config finds, their descriptions, and the module each file is in
warp --help                # the usage, with every flag
```

[diff.md](diff.md) explains how `diff` compares the two sides.

## Flags

| Flag | Effect |
| --- | --- |
| `--config <file>` | Config path. The project root is its directory. Default: the nearest `warp.yaml`, in the current directory or a directory above it. |
| `--reporter <name>` | Output format, default `text`. |
| `--fail` | Exit 1 when there are findings (`check`) or new or worse ones (`diff`). [Loosened](diff.md#loosened-settings) findings don't count. |
| `--since-last-run` | With `diff` and no head, compare the working tree with its findings at the last run with this flag. See [diff.md](diff.md#since-the-last-run). |
| `--threads <n>` | How many threads read files, default 1. On a big project, try 2 for `warp check` in CI, where warp reads every file, and go higher if it helps and there is memory to spare. Leave it at 1 in a hook that runs after each edit: most edits need only a few files read, and starting another thread takes longer than that. |
| `--rules` | With `model`, list the rule settings each module changes. |
| `--json` | With `model`, print the project and its modules as JSON, each with its resolved rule settings. |

## Reporters

| Reporter | Output |
| --- | --- |
| `text` | Each finding on one line, with its uses listed below it by module, then a link to each rule's page and a total. `check` also counts the findings by rule and module. For `diff`, findings are marked `new` or `worse (was N)`. |
| `json` | `{ findings }` for `check`; `{ added, worsened, resolved }` for `diff`. Each finding has the fields in [rules.md](rules.md#findings). |
| `sarif` | SARIF 2.1.0 for GitHub code scanning: the findings to act on, with paths from the repository root. |
| `claude-hook` | A Claude Code PostToolUse hook response, or nothing when there is nothing to act on. |
| `omp` | An omp `tool_result` handler result, or nothing when there is nothing to act on. |

The findings to act on are every finding for `check`, and the new and worse ones for `diff`. `text`, `claude-hook` and
`omp` link each rule's page once, after the findings, and `sarif` gives it as the rule's `helpUri`.

Text from the project never starts a line of its own: `text`, `claude-hook` and `omp` print a control character as its
JSON escape, such as `\n`. `text` lists the first 10 modules a finding's uses fall under, with 3 uses for each, and
says how many more there are. `claude-hook` and `omp` show an agent the first 20 findings, each cut at 500 characters
and without its uses, and then say how many more there are.

## Version check

`check`, `diff` and `model` stop before reading the config when the warp that is running isn't the version the project
asks for, as when an install is out of date:

```text
warp 0.11.1 is running, but package.json asks for 0.12.1. Run your package manager's install, then run the project's own warp, for example `pnpm exec warp` or `npx warp`.
```

The version comes from `dependencies` or `devDependencies` in the nearest `package.json` that lists
`@yearofthedan/warp`, in the config's directory or a directory above it. warp compares an exact version, such as
`0.12.1`, and a `^` or `~` range on a plain version, such as `^0.12.0`. It runs unchecked when no `package.json` lists
it, when the entry is anything else, such as `catalog:`, `workspace:*`, `link:../warp`, `latest` or `^0.12.0-beta.1`,
and when a prerelease runs under a range.

## Exit codes

| Code | When |
| --- | --- |
| `0` | The run finished: no findings to act on, or findings without `--fail`. |
| `1` | `--fail` was given and there are findings to act on. |
| `2` | warp could not run: a [version mismatch](#version-check), a config error, an unknown reporter, or a bad command line. |
