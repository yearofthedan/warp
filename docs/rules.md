# Rules

**Audience:** anyone choosing, setting or reading warp's rules.
**Purpose:** every built-in rule, and the fields of a finding.

A [ruleset](config.md#rulesets) on a module turns rules on or off and sets their options there and inside it. The
built-in rules fall into three classes, each with a ruleset that turns on all of its rules. Each rule's page shows a
config, code it reports with the finding it prints, code it passes, and its options. A project adds its own rules as
plugins: see [custom-rules.md](custom-rules.md).

## Boundaries

`warp:boundaries` checks that the module graph is the declared one.

| Rule | Reports | Options |
| --- | --- | --- |
| [`unclaimed-file`](../src/builtins/code/unclaimed-file/README.md) | A loose file. | |
| [`unresolved-import`](../src/builtins/code/unresolved-import/README.md) | A relative import that resolves to no file. | |
| [`import-outside-reach`](../src/builtins/config/import-outside-reach/README.md) | An import outside the importer's reach. | |
| [`package-outside-reach`](../src/builtins/config/package-outside-reach/README.md) | A package import that no `dependencies` in the importer's reach lists. | |
| [`package-glob`](../src/builtins/config/package-glob/README.md) | A `dependencies` entry of `npm:*` or `node:*`, with the packages to name instead. | |
| [`blanket-requires`](../src/builtins/config/blanket-requires/README.md) | An archetype slot its uses fill with a group as a whole, with the modules and packages to name instead. | |
| [`surface-overlap`](../src/builtins/code/surface-overlap/README.md) | A re-export, in a file on its module's surface, of another file on that surface. | |
| [`module-cycle`](../src/builtins/code/module-cycle/README.md) | A loop among sibling modules. | `types` |
| [`file-cycle`](../src/builtins/code/file-cycle/README.md) | A loop among files. | `types` |
| [`cross-module-reexport`](../src/builtins/code/cross-module-reexport/README.md) | A re-export of another module's file, other than one nested in the re-exporting module. | |
| [`dead-config`](../src/builtins/config/dead-config/README.md) | A `dependencies` entry or a surface the code doesn't use, an open module nothing imports, a module that matches no files, or an `exposes: all` that repeats the default. | |
| [`unused-export`](../src/builtins/code/unused-export/README.md) | A name on a module's entry or exposed files that no other module imports. | |

## Cohesion

`warp:cohesion` checks that each function, class, file and module holds one idea.

| Rule | Reports | Options |
| --- | --- | --- |
| [`function-cohesion`](../src/builtins/code/function-cohesion/README.md) | A function over a size tripwire whose statements fall into unrelated groups. | `maxLines` |
| [`cognitive-complexity`](../src/builtins/code/cognitive-complexity/README.md) | A function harder to follow than `max`, by SonarSource's measure. | `max` |
| [`class-cohesion`](../src/builtins/code/class-cohesion/README.md) | A class over a size tripwire whose stateful methods fall into groups that share no fields or calls (LCOM4). | `maxLines` |
| [`file-cohesion`](../src/builtins/code/file-cohesion/README.md) | A file over a size tripwire whose top-level code falls into unrelated groups (LCOM4). | `maxLines` |
| [`module-size`](../src/builtins/code/module-size/README.md) | A module whose own files hold more lines than `max`. | `max` |

## Coupling

`warp:coupling` checks how many connections each module makes to and from others.

| Rule | Reports | Options |
| --- | --- | --- |
| [`export-consumers`](../src/builtins/code/export-consumers/README.md) | An exported value used across more boundaries than `max`. | `max` |
| [`export-spread`](../src/builtins/code/export-spread/README.md) | A module more of whose children use one outside value than `max`. | `max`, `ignore` |
| [`export-surface`](../src/builtins/code/export-surface/README.md) | A module from whose own files other modules import more names than `max`. | `max` |
| [`module-dependencies`](../src/builtins/code/module-dependencies/README.md) | A module whose imports cross more boundaries than `max`. | `max`, `ignore` |
| [`repeated-derivation`](../src/builtins/code/repeated-derivation/README.md) | The same join on other modules' data, made by hand in two or more modules. | |

## Findings

A finding is one thing a rule reports. The `text` reporter prints its location, rule and message. The `json` reporter
gives every field:

```json
{
  "rule": "import-outside-reach",
  "key": "import-outside-reach:src/utils/slug.ts->src/db/client.ts",
  "file": "src/utils/slug.ts",
  "line": 1,
  "value": 1,
  "message": "src/utils/slug.ts (root.utils src/utils) imports src/db/client.ts (root.db src/db), which is outside utils's reach. ...",
  "details": { "from": "src/utils", "to": "src/db", "reason": "not-in-dependencies", "edges": ["..."] },
  "docs": "https://github.com/yearofthedan/warp/blob/main/src/builtins/config/import-outside-reach/README.md",
  "module": "src/utils"
}
```

| Field | Holds |
| --- | --- |
| `rule` | The rule's id, `namespace/id` for a plugin rule. |
| `key` | What identifies the finding across commits. [diff.md](diff.md#new-and-worse) compares by it. |
| `file`, `line` | Where to look. |
| `value` | How much: names imported, groups, complexity. A higher value at the head is worse. |
| `limit` | For a rule with a threshold, the one the value passed. |
| `message` | What is wrong and how to fix it, in one line. |
| `details` | The same facts as data, for an agent or a tool. Each rule's page describes its own. |
| `docs` | The rule's page. |
| `module` | The module of the finding's file, a test module for a test file. |
| `sites` | For a finding with more than one place to fix it, such as a loop: each place. |
| `parts` | For a finding that can grow, such as a loop: what it is made of. |

The `claude-hook` and `omp` reporters list each rule's page once after the findings, and `sarif` gives it as the
rule's `helpUri`.
