Rule: a public method that only its class calls is reported, to make private, or protected when a subclass overrides it.

```yaml warp.yaml
project:
  ruleset: [warp:exposure]
  modules:
    orders: { dir: src/orders }
    app: { files: src/main.ts, dependencies: [orders], public: true }
```

```ts src/orders/order.ts
export class Order {
  total() {
    return this.sum() * this.rate();
  }
  sum() {
    return 1;
  }
  rate() {
    return 1.2;
  }
}
```

```ts src/orders/export.ts
import { Order } from './order.ts';

export class ExportOrder extends Order {
  override rate() {
    return 1;
  }
}
```

```ts src/main.ts
import { ExportOrder } from './orders/export.ts';
console.log(new ExportOrder().total());
```

```sh
warp check
```

```text stdout
src/orders/order.ts:5 [overexposed-method] Order.sum in src/orders/order.ts is public, but only Order itself calls it. Make it private.
src/orders/order.ts:8 [overexposed-method] Order.rate in src/orders/order.ts is public, but only Order itself calls it, and a subclass overrides it. Make it protected.

By rule and module:
  overexposed-method  src/orders  2

Rule docs:
- overexposed-method: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/overexposed-method/README.md

2 findings
```
