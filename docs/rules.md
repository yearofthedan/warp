# Rules

**Audience:** anyone choosing, setting or reading warp's rules.
**Purpose:** every built-in rule, and the fields of a finding.

The built-in rules fall into four classes, each with a [ruleset](config.md#rulesets) that turns its rules on. Cohesion
has a second ruleset for its stricter rule. Each rule's page shows an example, how to fix a finding, and the rule's
options. [custom-rules.md](custom-rules.md) covers writing your own.

## Boundaries

`warp:boundaries` checks that the module graph is the declared one.

| Rule | Reports | Options |
| --- | --- | --- |
| [`unclaimed-file`](../src/builtins/code/unclaimed-file/README.md) | A loose file. | |
| [`unresolved-import`](../src/builtins/code/unresolved-import/README.md) | A relative import that resolves to no file. | |
| [`import-outside-reach`](../src/builtins/config/import-outside-reach/README.md) | An import outside the importer's reach. | |
| [`chain-outside-reach`](../src/builtins/config/chain-outside-reach/README.md) | A chain, such as `scope.disk.rename()`, that goes through a module in the file's reach to use one outside it. | |
| [`package-outside-reach`](../src/builtins/config/package-outside-reach/README.md) | A package import that no `dependencies` in the importer's reach lists. | |
| [`wildcard-package`](../src/builtins/config/wildcard-package/README.md) | A `dependencies` entry of `npm:*` or `node:*`, with the packages to name instead. | |
| [`requires-too-broad`](../src/builtins/config/requires-too-broad/README.md) | An archetype slot that its uses fill with a whole group. | |
| [`module-cycle`](../src/builtins/code/module-cycle/README.md) | A loop among sibling modules. | `types` |
| [`file-cycle`](../src/builtins/code/file-cycle/README.md) | A loop among files. | `types` |
| [`cross-module-reexport`](../src/builtins/code/cross-module-reexport/README.md) | A re-export of another module's file, other than one nested in the re-exporting module. | |
| [`dead-config`](../src/builtins/config/dead-config/README.md) | A dependency, a surface or a module that the code doesn't use, or an `exposes: all`, which repeats the default. | |

## Cohesion

`warp:cohesion` checks that each function, class, file and module holds one idea.

| Rule | Reports | Options |
| --- | --- | --- |
| [`complex-function`](../src/builtins/code/complex-function/README.md) | A function harder to follow than `max`, by SonarSource's measure. | `max` |
| [`unrelated-methods`](../src/builtins/code/unrelated-methods/README.md) | A class over a size tripwire whose stateful methods fall into groups that share no fields or calls (LCOM4). | `maxLines` |
| [`unrelated-file-parts`](../src/builtins/code/unrelated-file-parts/README.md) | A file over a size tripwire whose top-level code falls into unrelated groups (LCOM4). | `maxLines` |
| [`oversized-module`](../src/builtins/code/oversized-module/README.md) | A module whose own files hold more lines than `max`. | `max` |

`warp:cohesion:opinionated` adds a stricter rule.

| Rule | Reports | Options |
| --- | --- | --- |
| [`unrelated-statements`](../src/builtins/code/unrelated-statements/README.md) | A function over a size tripwire whose statements fall into unrelated groups. | `maxLines` |

## Coupling

`warp:coupling` checks how many connections each module makes to and from others, and how many of a
file's names have one other file as their only user.

| Rule | Reports | Options |
| --- | --- | --- |
| [`overshared-export`](../src/builtins/code/overshared-export/README.md) | An exported value used across more boundaries than `max`. | `max` |
| [`scattered-use`](../src/builtins/code/scattered-use/README.md) | A module more of whose children use one outside value than `max`. | `max`, `ignore` |
| [`wide-interface`](../src/builtins/code/wide-interface/README.md) | A module from whose own files other modules import more names than `max`. | `max` |
| [`too-many-dependencies`](../src/builtins/code/too-many-dependencies/README.md) | A module whose imports cross more boundaries than `max`. | `max`, `ignore` |
| [`over-familiar-file`](../src/builtins/code/over-familiar-file/README.md) | A file when one other file is the only user of more of its names than `max`, and calls two or more in one function. | `max` |
| [`duplicated-join`](../src/builtins/code/duplicated-join/README.md) | The same join on other modules' data, made by hand in two or more modules. | |

## Exposure

`warp:exposure` checks that nothing is more visible than its use needs, that a module offers each name one way, and that
a public folder names the files used from outside.

| Rule | Reports | Options |
| --- | --- | --- |
| [`dead-export`](../src/builtins/code/dead-export/README.md) | An export that nothing uses, or that only tests use. | |
| [`dead-method`](../src/builtins/code/dead-method/README.md) | A public method that nothing calls, or that only tests call. | `ignore`, `ignoreDecorators` |
| [`overexposed-export`](../src/builtins/code/overexposed-export/README.md) | An export that only its own file uses. | |
| [`overexposed-method`](../src/builtins/code/overexposed-method/README.md) | A public method that only its own class calls. | `ignore`, `ignoreDecorators` |
| [`unneeded-exposure`](../src/builtins/code/unneeded-exposure/README.md) | A name on a module's entry or exposed files that no other module imports. | |
| [`duplicate-exposure`](../src/builtins/code/duplicate-exposure/README.md) | A file on its module's surface that re-exports another file on that surface. | |
| [`undeclared-public-surface`](../src/builtins/config/undeclared-public-surface/README.md) | A `public: true` folder without `exposes` or `entry`, whose every export then counts as used. | |

## Findings

The `text` reporter prints a finding's location, rule, message and uses. The `json` reporter gives every field:

```json
{
  "rule": "import-outside-reach",
  "key": "import-outside-reach:src/utils/slug.ts->src/db/client.ts",
  "file": "src/utils/slug.ts",
  "line": 1,
  "value": 1,
  "message": "src/utils/slug.ts (project.utils src/utils) imports src/db/client.ts (project.db src/db), which is outside utils's reach. ...",
  "details": { "from": "src/utils", "to": "src/db", "reason": "not-in-dependencies", "edges": ["..."] },
  "docs": "https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md",
  "module": "src/utils"
}
```

| Field | Holds |
| --- | --- |
| `rule` | The rule's id, `namespace/id` for a plugin rule. |
| `key` | What identifies the finding across commits. [diff.md](diff.md#new-and-worse) compares by it. |
| `file`, `line` | Where to look. |
| `value` | How much: names imported, groups, complexity. `diff` reports a finding whose value rises as worse. |
| `limit` | For a rule with a threshold, the one the value passed. |
| `message` | What is wrong and how to fix it, in one line. |
| `details` | The same facts as data, for an agent or a tool. Its fields differ by rule. |
| `docs` | The rule's page, as it was in the version that ran. |
| `module` | The module of the finding's file, a test module for a test file. |
| `sites` | For a finding with more than one place to fix it, such as a loop: each place. |
| `uses` | For a finding about who uses or imports what: each `module` it names, with the `sites` of its uses. |
| `parts` | For a finding that can grow, such as a loop: what it is made of. |
