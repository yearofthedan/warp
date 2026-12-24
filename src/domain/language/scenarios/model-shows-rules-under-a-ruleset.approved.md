Rule: warp model --rules shows what each module's ruleset changes from the module above it.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
    rules:
      unrelated-file-parts: { maxLines: 15 }
      unrelated-statements: { maxLines: 6 }
      complex-function: { max: 4 }
  modules:
    domain: { dir: src/domain }
    app:
      dir: src/app
      dependencies: [domain]
      ruleset: { extends: [strict], rules: { unrelated-statements: off } }
    adapters: { dir: src/adapters, dependencies: [domain, app] }

rulesets:
  strict:
    rules: { unrelated-file-parts: { maxLines: 10 }, complex-function: { max: 2 } }
```

```json tsconfig.json
{
  "compilerOptions": { "target": "es2022", "module": "nodenext", "strict": true, "noEmit": true, "allowImportingTsExtensions": true },
  "include": ["src"]
}
```

```ts src/adapters/db/orderRepo.ts
import type { Order } from '../../domain/order.ts';

export interface OrderRow {
  id: string;
}

export const saveOrder = (order: Order): OrderRow => ({ id: order.id });
```

```ts src/adapters/index.ts
export * from './db/orderRepo.ts';
```

```ts src/app/handle.ts
import { place, type Order } from '../domain/order.ts';

export function handle(order: Order, log: (line: string) => void) {
  const placed = place(order);
  const id = placed.id;
  log(`placed ${id}`);
  const started = Date.now();
  const elapsed = Date.now() - started;
  console.log(elapsed);
}

export function grade(score: number, strict: boolean) {
  if (score > 90) {
    for (const n of [1, 2]) {
      if (strict && n > 1) return 'A+';
    }
    return 'A';
  } else if (score > 50 || strict) {
    return 'B';
  } else {
    return 'C';
  }
}
```

```ts src/app/index.ts
export { handle } from './handle.ts';
export { type Order } from '../domain/order.ts';
```

```ts src/domain/order.ts
import { saveOrder } from '../adapters/index.ts';
import type { OrderRow } from '../adapters/index.ts';

export interface Order {
  id: string;
}

export const place = (order: Order): OrderRow => saveOrder(order);
```

```ts src/domain/pricing.ts
import { type OrderRow } from '../adapters/db/orderRepo.ts';

const rate = 0.2;

export const tax = (amount: number) => amount * rate;

export const gross = (amount: number) => amount + tax(amount);

export function label(row: OrderRow) {
  return `order ${row.id}`;
}

export function shout(text: string) {
  return text.toUpperCase();
}

export const banner = (text: string) => shout(`** ${text} **`);
```

```ts src/stray.ts
export const stray = 1;
```

```sh
warp model --rules
```

```text stdout
project
  rules: complex-function {"max":4}, unrelated-file-parts {"maxLines":15}, unrelated-statements {"maxLines":6}, dead-export off, dead-method off, overexposed-export off, overexposed-method off, unneeded-exposure off, duplicate-exposure off, undeclared-public-surface off
  loose: src/stray.ts
  src/domain  domain: project.domain, 2 files
  src/app  app: project.app, 2 files
    rules: complex-function {"max":2}, unrelated-file-parts {"maxLines":10}, unrelated-statements off
  src/adapters  adapters: project.adapters, 2 files

3 modules, 7 files, 1 loose.
```
