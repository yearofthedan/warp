Rule: a comparison with a value from a warp:toolkit module is left out, and a join on business data is still reported.

```yaml warp.yaml
project:
  ruleset: { rules: { duplicated-join: on } }
  modules:
    tokens: { dir: src/tokens, ruleset: [warp:toolkit] }
    orders: { dir: src/orders, dependencies: [tokens] }
    editor: { dir: src/editor, dependencies: [tokens, orders], exposes: [] }
    sidebar: { dir: src/sidebar, dependencies: [tokens, orders], exposes: [] }
```

```ts src/tokens/theme.ts
export const THEME = { DARK: 'dark', LIGHT: 'light' };
```

```ts src/orders/order.ts
export interface Order {
  customerId: string;
  theme: string;
}
export interface Customer {
  id: string;
}
```

```ts src/editor/editor.ts
import type { Customer, Order } from '../orders/order.ts';
import { THEME } from '../tokens/theme.ts';
export const dark = (order: Order) => order.theme === THEME.DARK;
export const placed = (order: Order, customer: Customer) => order.customerId === customer.id;
```

```ts src/sidebar/sidebar.ts
import type { Customer, Order } from '../orders/order.ts';
import { THEME } from '../tokens/theme.ts';
export const isDark = (order: Order) => order.theme === THEME.DARK;
export const theirs = (orders: Order[], customer: Customer) => orders.filter((order) => order.customerId === customer.id);
```

```sh
warp check
```

```text stdout
src/editor/editor.ts:4 [duplicated-join] 2 modules each match Customer.id against Order.customerId: src/editor and src/sidebar. They each do the same coordination of src/orders's data by hand, so each must change when it does, and the copies can drift apart. src/orders should offer it, as a function or a field that holds the answer, for each to call.
  src/editor: src/editor/editor.ts:4
  src/sidebar: src/sidebar/sidebar.ts:4

By rule and module:
  duplicated-join  src/editor  1

Rule docs:
- duplicated-join: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/duplicated-join/README.md

1 finding
```
