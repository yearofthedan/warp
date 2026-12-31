Rule: a slot passes when an archetype nests itself and fills that slot with a group that includes it.

```yaml warp.yaml
project:
  ruleset: { rules: { requires-too-broad: on, import-outside-reach: on } }
  modules:
    base: { dir: src/base }
    ui:
      dir: src/ui
      modules:
        components: { dir: '*', archetype: component, dependencies: { above: base } }
archetypes:
  component:
    marker: '{name}.dom.ts'
    requires: [above]
    provides: { sharedAbove: [shared, above] }
    exposes: [render]
    modules:
      shared: { dir: shared, dependencies: [above] }
      render: { files: '{name}.dom.ts', dependencies: [shared, above, subcomponent.render] }
      subcomponent: { dir: '*', archetype: component, dependencies: { above: sharedAbove } }
```

```ts src/base/base.ts
export const base = 'base';
```

```ts src/ui/cart/shared/money.ts
export const money = 'money';
```

```ts src/ui/cart/cart.dom.ts
import { render as badge } from './badge/badge.dom.ts';
export const render = [badge];
```

```ts src/ui/cart/badge/badge.dom.ts
import { render as icon } from './icon/icon.dom.ts';
export const render = [icon];
```

```ts src/ui/cart/badge/icon/icon.dom.ts
import { base } from '../../../../base/base.ts';
import { money } from '../../shared/money.ts';
export const render = [base, money];
```

```sh
warp check
```

```text stdout
No findings.
```
