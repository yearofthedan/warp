Rule: a module that holds submodules counts only the names declared in its own files; each submodule counts its own.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:coupling]
    rules: { export-surface: { max: 2 } }
  modules:
    domain:
      dir: src/domain
      modules:
        orders: { dir: orders }
        billing: { dir: billing }
    app: { dir: src/app, dependencies: [domain] }
```

```ts src/domain/clock.ts
export const now = () => 0;
```

```ts src/domain/orders/order.ts
export const cancel = (id: string) => id;
export const refund = (id: string) => id;
export const close = (id: string) => id;
```

```ts src/domain/billing/invoice.ts
export const bill = (id: string) => id;
export const send = (id: string) => id;
```

```ts src/app/main.ts
import { now } from '../domain/clock.ts';
import { cancel, close, refund } from '../domain/orders/order.ts';
import { bill, send } from '../domain/billing/invoice.ts';
export const main = (id: string) => [now(), cancel(id), close(id), refund(id), bill(id), send(id)];
```

```sh
warp check
```

```text stdout
src/domain/orders/order.ts:1 [export-surface] src/domain/orders offers 3 names that other modules use (3 values, 0 types). Its limit here is 2. Other modules may import every file it owns: split it, or give it an exposes that lists fewer.

By rule and module:
  export-surface  src/domain/orders  1

1 finding
```
