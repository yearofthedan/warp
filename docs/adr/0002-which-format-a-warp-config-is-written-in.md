# 2. Which format a warp config is written in

Assessed: 2026-12-12

## Context

What format is a warp config written in?

- **Read at a glance.** The config is the structure doc of the codebase, read by people and agents
  ([vision](../vision.md#the-config-is-the-structure-doc)). Every piece of syntax and every name a reader has to learn
  before reading the config stands between them and the structure.
- **Edited by tools.** A finding names the config change that answers it, and a tool that applies such a change needs
  to read and write the config as data, keeping its comments and order.
- **Loaded safely.** A config that is code runs the user's code when warp loads it.
- **Checked while editing.** A config in TypeScript is type-checked in the editor; any other format is checked when
  warp loads it, or by a schema.
- **Ships to users.** The parser is a runtime dependency, installed into every project that uses warp.

## Options considered

| Option | Read at a glance | Edited by tools | Loaded safely | Checked while editing | Ships to users |
| --- | --- | --- | --- | --- | --- |
| TypeScript builders (`archetype().contains(...)`) | Chains and handles to learn | Needs a TypeScript program to rewrite | Runs user code | Type-checked | Nothing added |
| TypeScript object literal | Plain nesting, in TypeScript syntax | Needs a TypeScript program to rewrite | Runs user code | Type-checked | Nothing added |
| JSONC | Plain nesting; quotes and braces everywhere | Parsed by `typescript`, writes lose comments | Data only | Checked at load | Nothing added |
| YAML 1.2 | Plain nesting, least syntax | `yaml` keeps comments and order when it writes | Data only | Checked at load | `yaml` |
| A custom language | Shaped to warp | warp owns a parser and a formatter | Data only | Checked at load | Nothing added |

## Decision

A warp config is a `warp.yaml` file in YAML 1.2, read with the [`yaml`](https://www.npmjs.com/package/yaml) package.
The config holds no code: custom rules are TypeScript plugins, loaded by path. [docs/config.md](../config.md) is the
reference for the language.

Read at a glance, edited by tools and loaded safely decided it. The TypeScript options lose all three for an editor's
type check. A custom language reads best, but it is a format no person or agent already knows, and warp would own its
parser and formatter.

## Consequences

A config has no type check while it is edited. Loading checks its shape and the references between modules, so a
mistake shows on the next run. `yaml`'s releases and advisories are warp's to track, since it ships to every user.
A tool can rewrite a config and keep the comments people wrote in it.

## Holds while

- Decided: the config is the structure doc that people and agents read
  ([vision](../vision.md#the-config-is-the-structure-doc)). Wrong if the vision changes it.
- Checked: `yaml` keeps comments and order when it writes a document ([yaml](https://www.npmjs.com/package/yaml)).
  Wrong if a release drops that.
- Assumed: tools will edit configs as data, such as applying the config change a finding names. Wrong if no tool
  comes to write configs, which leaves edited by tools deciding nothing.
- Assumed: checks at load catch the mistakes a type check would catch while editing. Wrong if users report config
  mistakes that a type check would have shown sooner.
