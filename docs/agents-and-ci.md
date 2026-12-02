# Agents and CI

**Audience:** anyone wiring warp into a coding agent or a CI pipeline.
**Purpose:** the setups for Claude Code, omp and GitHub code scanning.

An agent runs [`warp diff`](diff.md) after each edit, so it sees the findings that edit made new or worse while it
still has the code in context. CI runs `warp check`, so the whole codebase is judged on every pull request. Each uses
the [reporter](cli.md#reporters) for the tool that reads it.

## Claude Code

To have Claude Code see what each edit made new or worse, [since the last run](diff.md#since-the-last-run), without
being blocked, add a `PostToolUse` hook to the project's `.claude/settings.json`:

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

The hook runs as you, outside Claude's permissions and sandbox, and warp runs the plugins its config names. The `ask`
rule has Claude ask before it edits the config, so an edit can't add a plugin that runs through the hook without you
seeing it.
[SECURITY.md](../SECURITY.md#running-warp-from-an-agent-hook) has the example and further hardening.

A non-empty delta prints a `hookSpecificOutput.additionalContext` response, which
Claude reads as context for its next step. When warp itself fails, as with a broken config, the response tells
Claude that warp is unavailable and why. It says so once, until the failure changes or a run succeeds. A repeat
exits 1, which Claude Code shows to you without blocking the edit.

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

After each edit, the `tool_result` handler runs warp and passes its `additionalContext` to the model with the next
request, without blocking the edit. omp runs `pi.exec` as you, with no approval, so the `tool_call` handler asks you
before any edit that names `warp.yaml`, and blocks it when omp has no UI to ask in. The shapes follow `@oh-my-pi/pi-coding-agent` 19.1.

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

Code scanning keeps the findings on `main` as alerts, and shows a pull request the ones it adds. Each result's
`partialFingerprints` holds the finding's key, so code scanning tracks a finding across commits the same way `diff`
does. To block a merge on new findings, add a code scanning rule to the branch's ruleset in the repository settings.
Once `main` has no findings, `pnpm exec warp check --fail` blocks on any finding without code scanning.

## Loosened settings in review

`check` judges the code with the config as it is now, so a raised `max` or a rule turned off hides its findings from
code scanning. [`diff`](diff.md#loosened-settings) reports them as `loosened`, and leaves the project to decide who
approves one. Two ways to have a person do so:

- List who approves config changes for `warp.yaml` in `CODEOWNERS`, and run `diff` on pull requests so the reviewer
  sees what each change hides:

  ```yaml
        - uses: actions/checkout@v4
          with:
            fetch-depth: 0
        # ...
        - run: pnpm exec warp diff origin/${{ github.base_ref }}...
  ```

- Have an edit hook ask before going on when a line of `warp diff HEAD --since-last-run` starts with `loosened:`, a
  setting the agent loosened.
