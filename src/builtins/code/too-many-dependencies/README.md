# too-many-dependencies

Report a module whose imports cross more boundaries than its limit.

Each area a module imports from is one more reason for it to change. A module that reaches into many is usually doing
several jobs, or orchestrating what one module in front of those areas should.

## Example

```yaml
project:
  ruleset: { extends: [warp:coupling], rules: { too-many-dependencies: { max: 2 } } }
  modules:
    domain: { dir: src/domain }
    icons: { dir: src/icons }
    strings: { dir: src/strings }
    ui: { dir: src/ui, dependencies: [domain, icons, strings] }
    app:
      dir: src/app
      dependencies: [domain, icons, strings, ui]
      ruleset: { rules: { too-many-dependencies: off } }
```

Incorrect code, `ui` reaching into three areas:

```ts fragment
// src/ui/card.ts
import type { Order } from '../domain/order.ts';
import { cross } from '../icons/icons.ts';
import { cancel } from '../strings/strings.ts';
```

```text
src/ui/card.ts:1 [too-many-dependencies] src/ui imports across 3 boundaries: src/domain, src/icons and src/strings. Its limit here is 2. Split it along what each part depends on, or reach some of them through one module.
  src/domain: src/ui/card.ts:1
  src/icons: src/ui/card.ts:2
  src/strings: src/ui/card.ts:3
```

`app` imports four areas, but it is the composition root, so the rule is off there.

Correct code: `widgets` builds the button from its icon and its label, and `ui` reaches both through it.

```yaml
widgets: { dir: src/widgets, dependencies: [icons, strings] }
ui: { dir: src/ui, dependencies: [domain, widgets] }
```

```ts fragment
// src/widgets/cancelButton.ts
import { cross } from '../icons/icons.ts';
import { cancel } from '../strings/strings.ts';
export const cancelButton = () => `${cross} ${cancel}`;
```

```ts fragment
// src/ui/card.ts
import type { Order } from '../domain/order.ts';
import { cancelButton } from '../widgets/cancelButton.ts';
```

## How to fix

Split the module along what each part depends on, or put one module in front of several areas it reaches.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

Each imported file counts as the module just below the nearest module it shares with the importer:

```text
src/
├── domain/order.ts, domain/rules/rule.ts   one boundary: src/domain
├── icons/icons.ts                          src/icons
└── ui/
    ├── card/card.ts                        imports domain/order.ts, domain/rules/rule.ts, icons/icons.ts
    └── page.ts                             imports card/card.ts, inside ui
```

`src/ui` and `src/ui/card` each cross 2 boundaries: `src/domain` and `src/icons`.

- Every module is judged at its own boundary, parents included, against the limit in its own ruleset.
- Type-only imports count: knowing an area's types is knowing the area.
- Tests and packages don't count.
- The finding sits in a file the module owns, or in its shallowest submodule with a crossing import if it owns none.
- `import { a, b, c }` from one file counts once. [`wide-interface`](../wide-interface/README.md) counts the names.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `max` | `4` | The most boundaries a module's imports may cross. |
| `ignore` | `[]` | Modules whose imports don't count, named as [`dependencies`](../../../../docs/config.md#rulesets) are, from where the ruleset is written. |

## When not to use it

- **For a composition root**, which wires everything together: write `too-many-dependencies: off` in its ruleset.
- **For utilities every module uses on purpose**, such as a strings table: name them in `ignore`, high in the tree. The
  rule still counts every other module:

  ```yaml
  ruleset: { rules: { too-many-dependencies: { ignore: [strings] } } }
  ```
