# Hexagonal layout

**Audience:** anyone writing a config for a codebase laid out as ports and adapters.
**Purpose:** a worked config for that layout, and the findings it gives when a use case reaches an adapter.

```text
src/
├── domain/order.ts                 the model, importing nothing
├── application/
│   ├── orders.ts                   the Orders port
│   ├── placeOrder.ts               a use case, importing the domain and its port
│   ├── cancelOrder.ts              a use case that imports an adapter instead
│   ├── fakeOrders.ts               a fake Orders, for tests
│   └── placeOrder.test.ts          tests the use case with the fake
├── adapters/
│   ├── memoryOrders.ts             implements Orders in memory
│   └── pgOrders.ts                 implements Orders with pg
└── main.ts                         wires an adapter into the use case
```

`domain` has no dependencies, so it imports only its own files. `application` reaches the domain alone, so a use case
names ports, and adapters implement them. Each module exposes the files others may import, and `adapters` is the only
module granted `pg`. `main` wires `application` and `adapters` together, so it takes the `warp:wiring` ruleset.

The fake implements the port, so it sits beside the port as a test module of `application`. A fake left in `adapters`
would have the use case's tests importing an adapter.

```yaml warp.yaml
project:
  modules:
    domain: { dir: src/domain, exposes: { files: [order.ts] } }
    application:
      dir: src/application
      dependencies: [domain]
      exposes: { files: [orders.ts, placeOrder.ts] }
      test:
        modules:
          fakes: { files: 'fake*.ts', of: [self] }
          tests: { files: '*.test.ts', of: [self], dependencies: [fakes, testing] }
    adapters:
      dir: src/adapters
      dependencies: [domain, application, npm:pg]
      exposes: { files: [memoryOrders.ts, pgOrders.ts] }
    main: { files: src/main.ts, dependencies: [application, adapters], public: true, ruleset: [warp:wiring] }
  test:
    provides: { testing: [npm:vitest] }
    ruleset: [warp:test]
  ruleset: [warp:boundaries, warp:cohesion, warp:coupling]
```

```ts src/domain/order.ts
export interface Order {
  id: string;
  total: number;
}

export const order = (id: string, total: number): Order => ({ id, total });
```

```ts src/application/orders.ts
import type { Order } from '../domain/order.ts';

export interface Orders {
  save(order: Order): Promise<void>;
}
```

```ts src/application/placeOrder.ts
import { order } from '../domain/order.ts';
import type { Orders } from './orders.ts';

export const placeOrder = (orders: Orders) => async (id: string, total: number) => {
  await orders.save(order(id, total));
};
```

Every import keeps to the design but one: `cancelOrder` imports an adapter where `placeOrder` takes the port as a
parameter.

```ts src/application/cancelOrder.ts
import { order } from '../domain/order.ts';
import { memoryOrders } from '../adapters/memoryOrders.ts';

export const cancelOrder = async (id: string) => {
  await memoryOrders.save(order(id, 0));
};
```

```ts src/application/fakeOrders.ts
import type { Order } from '../domain/order.ts';
import type { Orders } from './orders.ts';

export const fakeOrders = (): Orders & { saved: Order[] } => {
  const saved: Order[] = [];
  return { saved, save: async (order) => void saved.push(order) };
};
```

```ts src/application/placeOrder.test.ts
import { expect, it } from 'vitest';
import { fakeOrders } from './fakeOrders.ts';
import { placeOrder } from './placeOrder.ts';

it('saves the order', async () => {
  const orders = fakeOrders();
  await placeOrder(orders)('a', 10);
  expect(orders.saved).toEqual([{ id: 'a', total: 10 }]);
});
```

```ts src/adapters/memoryOrders.ts
import type { Order } from '../domain/order.ts';
import type { Orders } from '../application/orders.ts';

const saved: Order[] = [];

export const memoryOrders: Orders = { save: async (order) => void saved.push(order) };
```

```ts src/adapters/pgOrders.ts
import pg from 'pg';
import type { Orders } from '../application/orders.ts';

export const pgOrders = (url: string): Orders => {
  const pool = new pg.Pool({ connectionString: url });
  return { save: async (order) => void (await pool.query('insert into orders values ($1, $2)', [order.id, order.total])) };
};
```

```ts src/main.ts
import { pgOrders } from './adapters/pgOrders.ts';
import { placeOrder } from './application/placeOrder.ts';

export const place = placeOrder(pgOrders('postgres://localhost/shop'));
```

The fix is in the code, as [fixing findings](../fixing-findings.md#read-it-as-a-question-about-the-design) describes:
`cancelOrder` takes `Orders` as a parameter, as `placeOrder` does, and `main.ts` passes the adapter in. On this project,
`warp check` reports the import and the loop between modules it closes:

```sh
warp check
```

```text stdout
src/application/cancelOrder.ts:2 [import-outside-reach] src/application/cancelOrder.ts (project.application src/application) imports src/adapters/memoryOrders.ts (project.adapters src/adapters), which is outside application's reach. No declared path allows this: either the import or the structure is wrong.
src/adapters/memoryOrders.ts:2 [module-cycle] src/adapters and src/application import each other in a loop: src/adapters -> src/application (src/adapters/pgOrders.ts:2 imports src/application/orders.ts, and 1 other import), src/application -> src/adapters (src/application/cancelOrder.ts:2 imports src/adapters/memoryOrders.ts). Break it at one of these imports: move what both sides need into a module they both use, or have the inner module own an interface that the outer one implements.

By rule and module:
  import-outside-reach  src/application  1
  module-cycle          src/adapters     1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md
- module-cycle: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/module-cycle/README.md

2 findings
```
