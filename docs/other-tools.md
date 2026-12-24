# warp and other tools

**Audience:** anyone comparing warp with another structure checker, or moving a dependency-cruiser config to warp.
**Purpose:** what each tool describes, where warp differs, and how dependency-cruiser's rules map onto `warp.yaml`.

## What each tool describes

| Tool | Describes | Where warp differs |
| --- | --- | --- |
| [dependency-cruiser](https://github.com/sverweij/dependency-cruiser) | Rules over dependencies between paths matched by regular expressions: `forbidden`, `allowed` and `required`. It also finds cycles, orphans and unreachable modules. | warp declares modules and what each may reach, so an import is allowed by name rather than matched by a pattern. A module also declares what it exposes, and warp measures coupling, size and cohesion on the same model. |
| [eslint-plugin-boundaries](https://github.com/javierbrea/eslint-plugin-boundaries) | Element types matched by pattern, and which types may import which, as ESLint rules. | It reports in the editor through ESLint. warp runs from the command line, nests modules inside modules, and `diff` reports only what a change makes new or worse. |
| [Sheriff](https://softarc-consulting.github.io/sheriff/) | A module per folder with an `index.ts` barrel or a tag, and rules from tag to tag. A file outside a module that imports past its barrel is reported. | Closest in shape. warp nests modules, describes a repeated kind of module once as an archetype, and lets a module expose files other than one barrel. |
| [knip](https://knip.dev) | Unused files, exports and dependencies. | warp's [`dead-export`](../src/builtins/code/dead-export/README.md) reports unused exports through the `warp:exposure` ruleset, and [`unclaimed-file`](../src/builtins/code/unclaimed-file/README.md) reports a file in no module. |
| [fallow](https://github.com/fallow-rs/fallow) | Zones matched by glob, which zones each zone may import, and which of a zone's files other zones may import. It also finds cycles, complex functions, and duplicated and unused code. `fallow audit` fails only on what a change adds. | fallow looks for more kinds of problem, and finds a monorepo's packages by itself. warp also reports [classes and files whose parts are unrelated](rules.md#cohesion), and [limits how many connections each module makes to others](rules.md#coupling). |
| [archy](https://github.com/hslee16/archy) | For Python: layers matched by pattern, and which may not import which. It also finds cycles, complex functions and duplicated code, and `archy diff --since <ref>` reports what changed since a git ref. | warp checks TypeScript. A module lists what it may import, where an archy layer lists what it may not, and warp also reports [classes and files whose parts are unrelated](rules.md#cohesion). |
| [Sonargraph](https://www.hello2morrow.com/products/sonargraph) | A commercial tool, with a free edition for metrics and cycles, for Java, C#, Python, TypeScript and other languages. It has a language for describing an architecture, hundreds of metrics, and a build gate that can fail when the code is worse than a baseline, an earlier version it is compared with. | Sonargraph covers more languages and draws the dependencies. warp is open source, takes its baseline from git, and describes the modules in one YAML file. |

## Moving from dependency-cruiser

A dependency-cruiser config mostly lists what may not happen. `warp.yaml` lists what each module may reach, and anything
else is a finding, so most rules become a line of a module.

| dependency-cruiser | warp |
| --- | --- |
| A `forbidden` rule from one folder to the folders it may not import | That folder's module, with `dependencies` naming what it may import |
| `pathNot` exempting test files from a rule | A [test module](config.md#tests), with a reach of its own |
| `$1` in `to.path`, so a file reaches only its own folder's internals | An [archetype](config.md#archetypes) whose `exposes` names the front door |
| `dependencyTypes: ['npm']` or `['core']` | `npm:` and `node:` entries in `dependencies` |
| `circular` | [`module-cycle`](../src/builtins/code/module-cycle/README.md) and [`file-cycle`](../src/builtins/code/file-cycle/README.md) |
| A `required` rule | A [plugin rule](custom-rules.md#a-rule-that-requires-an-import) |

Four `forbidden` rules keep layers pointing inward:

```js
// .dependency-cruiser.mjs
forbidden: [
  { name: 'domain-inward', from: { path: '^src/domain/' }, to: { path: ['^src/application/', '^src/adapters/', '^src/ui/'] } },
  { name: 'application-inward', from: { path: '^src/application/' }, to: { path: ['^src/adapters/', '^src/ui/'] } },
  { name: 'adapters-inward', from: { path: '^src/adapters/' }, to: { path: ['^src/application/', '^src/ui/'] } },
  { name: 'ui-inward', from: { path: '^src/ui/', pathNot: '\\.test\\.ts$' }, to: { path: ['^src/domain/', '^src/adapters/'] } },
]
```

The same layers in warp name what each may reach, and the tests get their own module in place of the `pathNot`:

```yaml fragment
project:
  modules:
    domain: { dir: src/domain }
    application: { dir: src/application, dependencies: [domain] }
    adapters: { dir: src/adapters, dependencies: [domain] }
    ui: { dir: src/ui, dependencies: [application], test: { dependencies: [adapters] } }
```

A component that others reach only through its render, written in dependency-cruiser as a `$1` back-reference with a
list of exemptions, is an archetype with `exposes: [render]`: [UI components](examples/ui-components.md) works it
through.
