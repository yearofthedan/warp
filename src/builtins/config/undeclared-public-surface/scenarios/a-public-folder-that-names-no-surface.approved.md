Rule: a public folder without exposes or entry is reported, and once it names its surface, the unused code behind it is reported too.

```yaml warp.yaml
project:
  ruleset: [warp:boundaries, warp:exposure]
  modules:
    adapters: { dir: src/adapters, public: true }
    commands: { dir: src/commands, public: true, exposes: { files: [cli.ts] } }
```

```ts src/adapters/cli.ts
export const run = () => 'run';
```

```ts src/adapters/format.ts
export const bold = (text: string) => `**${text}**`;
```

```ts src/commands/cli.ts
export const start = () => 'start';
```

```ts src/commands/format.ts
export const italic = (text: string) => `_${text}_`;
```

```sh
warp check
```

```text stdout
src/commands/format.ts:1 [dead-export] src/commands/format.ts exports italic, but nothing uses it. Delete it.
warp.yaml:4 [undeclared-public-surface] project.adapters doesn't say which of its files are used from outside the project, so public: true on src/adapters counts every export there as used. Name those files with exposes or entry.

By rule and module:
  dead-export                src/commands  1
  undeclared-public-surface  warp.yaml     1

Rule docs:
- dead-export: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/dead-export/README.md
- undeclared-public-surface: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/undeclared-public-surface/README.md

2 findings
```
