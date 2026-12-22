# Agents and CI

**Audience:** anyone wiring warp into a coding agent or a CI pipeline.
**Purpose:** the setups for Claude Code, omp and GitHub code scanning.

An agent runs [`warp diff`](diff.md) after each edit, so it sees what that edit made new or worse while it still has the
code in context. CI runs `warp check` over the whole codebase.

## Claude Code

Add a `PostToolUse` hook to the project's `.claude/settings.json`. Claude sees each new or worse finding
[once](diff.md#since-the-last-run), and its edits go through either way:

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Edit|MultiEdit|Write",
        "hooks": [
          { "type": "command", "command": "cd \"$CLAUDE_PROJECT_DIR\" && pnpm exec warp diff HEAD --since-last-run --reporter claude-hook", "timeout": 60 }
        ]
      }
    ]
  },
  "permissions": {
    "ask": ["Edit(warp.yaml)"]
  }
}
```

Keep the `ask` rule: the hook runs as you, and runs any plugin the config names, so Claude has to ask before it edits
`warp.yaml`. [SECURITY.md](../SECURITY.md#running-warp-from-an-agent-hook) has an example and further hardening.

When warp itself fails, as with a broken config, the hook tells Claude once that warp is unavailable and why. Repeats of
the same failure are shown to you.

To confirm it works, run the hook's command with a clean tree: it prints nothing. Add an import that no `dependencies`
allows and run it again: it prints a `hookSpecificOutput` naming the import.

## omp

omp runs code after each edit through an extension. Save this as `.omp/extensions/warp.ts` in the project, and start a
new omp session to load it:

```ts fragment
const edits = ['edit', 'write', 'ast_edit', 'apply_patch'];

export default function warp(pi) {
  pi.on('tool_call', async (event, context) => {
    if (!edits.includes(event.toolName) || !JSON.stringify(event.input).includes('warp.yaml')) return undefined;
    const allowed = context.hasUI && (await context.ui.confirm('Edit the warp config?', 'warp runs the plugins it names after the edit.'));
    return allowed ? undefined : { block: true, reason: 'Editing the warp config needs the user to allow it.' };
  });
  pi.on('tool_result', async (event, context) => {
    if (event.isError || !edits.includes(event.toolName)) return undefined;
    const args = ['exec', 'warp', 'diff', 'HEAD', '--since-last-run', '--reporter', 'omp'];
    const run = await pi.exec('pnpm', args, { cwd: context.cwd, timeout: 60_000 });
    if (run.code !== 0) return { additionalContext: `warp is unavailable, so edits are not checked: ${run.stderr.trim()}` };
    return run.stdout.trim() === '' ? undefined : JSON.parse(run.stdout);
  });
}
```

The `tool_result` handler runs warp after each edit and passes what it found to the model with the next request. omp
runs warp as you, with no approval, so the `tool_call` handler asks you before any edit that names `warp.yaml`, and
blocks it when omp has no UI to ask in. The extension is written for `@oh-my-pi/pi-coding-agent` 19.1.

## GitHub code scanning

```yaml
# .github/workflows/warp.yml
name: warp
on:
  push:
    branches: [main]
  pull_request:
permissions:
  contents: read
  security-events: write
jobs:
  warp:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 26
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm exec warp check --reporter sarif > warp.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: warp.sarif
```

Code scanning keeps the findings on `main` as alerts, and shows a pull request the ones it adds. To block a merge on new
findings, add a code scanning rule to the branch's ruleset in the repository settings. Once `main` has no findings,
`pnpm exec warp check --fail` blocks on any finding without code scanning.
