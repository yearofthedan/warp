# Custom rules

**Audience:** anyone writing a rule of their own for warp.
**Purpose:** how to add a rule as a plugin, and the facts and context a rule reads.

A plugin is a file whose default export is an object with a `rules` list. The config names it under `plugins`, by a path
from the config's folder or an `npm:` package, and gives it a namespace. Rulesets then name its rules as `namespace/id`.

## A file rule

This rule reports a UI file that reaches a port through the application's barrel:

```ts
// warp/rules.ts
import { matchesGlob } from 'node:path';
import { ConfigError, type FileRule, type Plugin } from '@yearofthedan/warp';

const noPortsThroughApplication: FileRule<{ ports: string[] }> = {
  id: 'no-ports-through-application',
  docs: 'https://example.com/no-ports-through-application.md', // optional, linked from its findings
  defaults: { ports: ['src/application/ports/**'] },
  parseOptions: ({ ports, ...rest }, at) => {
    if (Object.keys(rest).length > 0) throw new ConfigError(`${at}: unknown key ${Object.keys(rest).join(', ')}`);
    if (ports === undefined) return {};
    if (!Array.isArray(ports) || !ports.every((glob) => typeof glob === 'string')) throw new ConfigError(`${at}.ports: expected globs`);
    return { ports };
  },
  check: ({ file, options }) =>
    file.imports
      .filter((edge) => edge.via && options.ports.some((glob) => matchesGlob(edge.to, glob)))
      .map((edge) => ({
        rule: 'no-ports-through-application',
        key: `no-ports-through-application:${file.path}->${edge.to}`,
        file: file.path,
        line: edge.line,
        value: edge.names.length,
        message: `${file.path} reaches the port ${edge.to} through ${edge.via}. Call a use case instead.`,
      })),
};

export default { rules: [noPortsThroughApplication] } satisfies Plugin;
```

```yaml
# warp.yaml
plugins:
  local: ./warp/rules.ts

project:
  modules:
    domain: { files: 'src/domain/**' }
    application:
      files: 'src/application/**'
      dependencies: [domain]
      exposes: { files: [src/application/index.ts] }
    ui:
      files: 'src/ui/**'
      dependencies: [application, domain]
      ruleset: { rules: { local/no-ports-through-application: on } }
  ruleset: [warp:boundaries, warp:cohesion, warp:coupling]
```

- A plugin's rules run only where a ruleset turns them on: here, in `ui` alone. A plugin can also offer rulesets,
  `export default { rules, rulesets: { recommended: { rules: { 'local/no-ports-through-application': 'on' } } } }`,
  which a config extends as `local:recommended`. Their rule ids carry the namespace, as in the config.
- Relative imports need their `.ts` extension, and an import of types alone must be `import type`, since Node strips
  types without resolving them.
- `defaults` and `parseOptions` are optional: a rule without them takes no options. `wholeNumberOptions` and
  `ConfigError` are exported for writing `parseOptions`.
- `moduleOptions: ['ignore']` marks options that list modules by name. warp resolves each name from where its ruleset is
  written, as [`dependencies`](config.md#names) are, and the rule gets the ids of the modules named.
- `exportOptions: ['ignoreDecorators']` marks options that list exports, each as a module or package and a name:
  `web#Get` or `npm:web#Get`. warp resolves a module's name as it does for `moduleOptions`, and the rule gets each entry
  as written, with a module named by its id, such as `ui/card#Get`.
- A rule's findings get the namespaced `rule`, and keys prefixed with the namespace. They link to the rule's `docs` when
  it has one.
- `diff` caches findings by the config and every file its plugins import, so editing a rule redoes the base.

## A rule that requires an import

A rule can also report an import that is missing. In this project every DSL builds its steps on the driver contract, so
each `*.dsl.ts` must import `src/drivers/driver.ts`:

```ts
// warp/dsl.ts
import type { FileRule, Plugin } from '@yearofthedan/warp';

const contract = 'src/drivers/driver.ts';

const dslOnDriver: FileRule = {
  id: 'dsl-on-driver',
  check: ({ file }) =>
    file.path.endsWith('.dsl.ts') && !file.imports.some((edge) => edge.to === contract)
      ? [
          {
            rule: 'dsl-on-driver',
            key: `dsl-on-driver:${file.path}`,
            file: file.path,
            line: 1,
            value: 1,
            message: `${file.path} imports nothing from ${contract}. Build its steps on the driver contract.`,
          },
        ]
      : [],
};

export default { rules: [dslOnDriver] } satisfies Plugin;
```

It loads like the plugin above, as `dsl: ./warp/dsl.ts` under `plugins`, and its rule is `dsl/dsl-on-driver`.

## What a rule reads

warp analyses each file once, and every rule reads the facts it found.

A `FileRule` reads one file at a time, with the options that resolve for that file. Its `file` (`FileFacts`) holds:

| Field | Holds |
| --- | --- |
| `path`, `lines` | The file's path from the project root, and its length. |
| `imports` | Each `ImportEdge`, one import of a project file: `from`, `to`, `specifier`, `names`, `typeOnly`, `line`, `reExport` for a re-export, and `via` when it went through a barrel. `to` is the file that declares the names, and `names` are what it exports them as, `*` for a namespace. An import of values and types from one file is two edges, so `typeOnly` holds for each name. |
| `externals` | Each package import: `package`, `specifier`, `names`, `typeOnly`, `line`. |
| `unresolved` | Each relative import that resolves to no file: `specifier`, `line`. |
| `members` | The top-level declarations, such as `cartTotal`, and the links between those that use each other. The cohesion rules read it. |
| `functions` | Each function's statements and complexity. |
| `classes` | Each class. Its `members` are its methods and fields, and the links between those that share state or call each other. Its `methods` are its public methods and function fields, each with its `name` and `line`. A method that a base class or interface also declares has `declaredBy`, which is `project` or `library` for where that type is declared. When that type is a class in the project, `overrides` is the method on it that this one overrides, as a `Declared`. |
| `exports` | Each name the file exports: `name`, `line`, and the `declared` it resolves to, whose `name` is `*` for a namespace. |
| `mentions` | Each name read as a property (`order.total`), destructured (`const { total } = order`) or written as a string that is a valid identifier (`'total'`), once per line: `name` and `line`. |
| `chains` | Each use of a value through a chain such as `order.items.length`: its `line`, whether it ends in a call, the imported value it starts from as `root`, when there is one, and each `hop` onto a member that another project file declares. A hop has `data: true` when the member is a field declared in an interface or object type and its type isn't a function. `within` identifies the function the use is in: two uses in one file with the same number are in the same function. It is absent outside any function. A function passed straight to a call is part of the function around it, if there is one. |
| `routes` | Each use of a value read through two or more members of types that other project files declare: its `line`, and the `members` in order, each named by the type it is read from. The value is followed through calls, `await`, indexes, variables and destructuring. |
| `joins` | Each comparison (`===`, `!==`, `==`, `!=`) and key lookup (`map[key]`) whose two sides are both members other project files declare: its `line`, its `kind` (`compare` or `key`), and the `left` and `right` members. |

A chain's `root` and hops, a route's `members`, a join's `left` and `right`, and an export's `declared` are each a
`Declared`: the `file`, the top-level `name`, and the `member` when it names one below that.

| Code | `Declared` |
| --- | --- |
| `order.cancel()` on an `Order` | `{ name: 'Order', member: 'cancel' }` |
| `entry.sku` on an `Item \| Bundle` | `{ name: 'Bundle \| Item', member: 'sku' }` |
| the root of a namespace import | `{ name: '*' }` |

Routes differ on an unnamed union: a member of `Item | Bundle` is named by one of the types that another project file
declares.

A `ProjectRule`, with `scope: 'project'`, reads the whole project once. Its context holds:

| Field | Holds |
| --- | --- |
| `project` | Every file's facts. |
| `config` | The loaded config. |
| `model` | `modules` is every module. `root` is the project, which holds the top modules and the files in no module. `places` is the project and every module. `moduleOf` gives a file's module, or the project for a file in no module. |
| `verdicts` | For each import between project files, whether the importer's reach allows it, with the grant that allows it or the reason it is refused. |
| `atFile`, `atModule` | The rule's setting for a file or a module, so the rule skips where it is off. |

The types are exported from `@yearofthedan/warp`, and [`src/builtins/`](../src/builtins) holds the built-in rules, each
a working example of one kind or the other.
