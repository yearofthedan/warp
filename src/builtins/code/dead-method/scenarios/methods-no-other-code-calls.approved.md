Rule: a public method is reported when nothing calls it or only tests do, and one that only its class calls is reported as overexposed.

```yaml warp.yaml
project:
  ruleset: [warp:exposure]
  modules:
    orders: { dir: src/orders }
    app: { files: src/main.ts, dependencies: [orders], public: true }
  test: { modules: { tests: { files: '**/*.test.ts', of: [orders] } } }
```

```ts src/orders/store.ts
export interface Store {
  read(): number[];
  clear(): void;
}
```

```ts src/orders/order.ts
import type { Store } from './store.ts';

export class MemoryStore implements Store {
  read() {
    return [1];
  }
  clear() {}
  toString() {
    return 'store';
  }
}

export class Order {
  constructor(private readonly store: Store) {}
  total() {
    return this.sum() * 1.2;
  }
  sum() {
    return this.store.read().reduce((sum, price) => sum + price, 0);
  }
  count() {
    return 1;
  }
}
```

```ts src/orders/order.test.ts
import { MemoryStore, Order } from './order.ts';
console.log(new Order(new MemoryStore()).count());
```

```ts src/main.ts
import { MemoryStore, Order } from './orders/order.ts';
console.log(new Order(new MemoryStore()).total());
```

```sh
warp check
```

```text stdout
src/orders/order.ts:7 [dead-method] MemoryStore.clear in src/orders/order.ts is public, but nothing calls it. Call it where it is meant to be used, or delete it here and from the type MemoryStore extends or implements.
src/orders/order.ts:21 [dead-method] Order.count in src/orders/order.ts is public, but only tests call it. Delete it with its tests.
src/orders/order.ts:18 [overexposed-method] Order.sum in src/orders/order.ts is public, but only Order itself calls it. Make it private.

By rule and module:
  dead-method         src/orders  2
  overexposed-method  src/orders  1

Rule docs:
- dead-method: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/dead-method/README.md
- overexposed-method: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/overexposed-method/README.md

3 findings
```
