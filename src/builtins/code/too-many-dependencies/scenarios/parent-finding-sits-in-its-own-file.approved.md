Rule: a parent's finding sits at the first crossing import in a file the parent owns, not in a child's file.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:coupling]
    rules: { too-many-dependencies: { max: 2 } }
  modules:
    domain: { dir: src/domain }
    icons: { dir: src/icons }
    strings: { dir: src/strings }
    ui:
      dir: src/ui
      dependencies: [domain, icons, strings]
      modules:
        card: { dir: card }
```

```ts src/domain/order.ts
export interface Order {
  id: string;
}
```

```ts src/icons/icons.ts
export const close = 'x';
```

```ts src/strings/strings.ts
export const title = 'Order';
```

```ts src/ui/card/card.ts
import { close } from '../../icons/icons.ts';
import { title } from '../../strings/strings.ts';
export const card = () => [title, close];
```

```ts src/ui/page.ts
import { card } from './card/card.ts';
import type { Order } from '../domain/order.ts';
export const page = (order: Order) => [order.id, ...card()];
```

```sh
warp check
```

```text stdout
src/ui/page.ts:2 [too-many-dependencies] src/ui imports across 3 boundaries: src/domain, src/icons and src/strings. Its limit here is 2. Split it along what each part depends on, or reach some of them through one module.
  src/domain: src/ui/page.ts:2
  src/icons: src/ui/card/card.ts:1
  src/strings: src/ui/card/card.ts:2

By rule and module:
  too-many-dependencies  src/ui  1

Rule docs:
- too-many-dependencies: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/too-many-dependencies/README.md

1 finding
```
