Rule: a module is reported once its imports cross more boundaries than its limit, and a composition root turns it off.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:coupling]
    rules: { too-many-dependencies: { max: 2 } }
  modules:
    domain: { dir: src/domain }
    icons: { dir: src/icons, ruleset: [warp:toolkit] }
    strings: { dir: src/strings, ruleset: [warp:toolkit] }
    ui: { dir: src/ui, dependencies: [domain, icons, strings] }
    app:
      dir: src/app
      dependencies: [domain, icons, strings, ui]
      ruleset: { rules: { too-many-dependencies: off } }
```

```ts src/domain/order.ts
export interface Order {
  id: string;
}
```

```ts src/icons/icons.ts
export const cross = '×';
```

```ts src/strings/strings.ts
export const cancel = 'Cancel';
```

```ts src/ui/card.ts
import type { Order } from '../domain/order.ts';
import { cross } from '../icons/icons.ts';
import { cancel } from '../strings/strings.ts';
export const card = (order: Order) => `${cross} ${cancel} ${order.id}`;
```

```ts src/app/main.ts
import type { Order } from '../domain/order.ts';
import { cross } from '../icons/icons.ts';
import { cancel } from '../strings/strings.ts';
import { card } from '../ui/card.ts';
export const main = (order: Order) => [cross, cancel, card(order)];
```

```sh
warp check
```

```text stdout
src/ui/card.ts:1 [too-many-dependencies] src/ui imports across 3 boundaries: src/domain, src/icons and src/strings. Its limit here is 2. Split it along what each part depends on, or reach some of them through one module.
  src/domain: src/ui/card.ts:1
  src/icons: src/ui/card.ts:2
  src/strings: src/ui/card.ts:3

By rule and module:
  too-many-dependencies  src/ui  1

Rule docs:
- too-many-dependencies: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/too-many-dependencies/README.md

1 finding
```
