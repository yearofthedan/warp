Rule: an adapter that is the only user of three names isn't reported when each of its functions calls one of them, and is reported when one function calls two.

```yaml warp.yaml
project:
  ruleset: { rules: { over-familiar-file: on } }
  modules:
    src: { dir: src, public: true }
```

```ts src/bank/client.ts
export const fetchCharge = (id: string): number => id.length;
export const createCharge = (cents: number): number => cents;
export const refundCharge = (id: string, cents: number): number => cents - id.length;
```

```ts src/bank/payments.ts
import { createCharge, fetchCharge, refundCharge } from './client.ts';

export const payments = {
  find: (id: string) => fetchCharge(id) / 100,
  pay: (euros: number) => createCharge(euros * 100) / 100,
  refund: (id: string, euros: number) => refundCharge(id, euros * 100) / 100,
};
```

```ts src/shop/client.ts
export const fetchCharge = (id: string): number => id.length;
export const createCharge = (cents: number): number => cents;
export const refundCharge = (id: string, cents: number): number => cents - id.length;
```

```ts src/shop/payments.ts
import { createCharge, fetchCharge, refundCharge } from './client.ts';

export const payments = {
  find: (id: string) => fetchCharge(id) / 100,
  pay: (euros: number) => createCharge(euros * 100) / 100,
  refundAll: (id: string) => refundCharge(id, fetchCharge(id)) / 100,
};
```

```sh
warp check
```

```text stdout
src/shop/client.ts:1 [over-familiar-file] src/shop/payments.ts is the only file that uses 3 names from src/shop/client.ts: createCharge, fetchCharge, refundCharge. Its limit here is 2. Join the two files, or move the code that calls these names in beside them and export the result.

By rule and module:
  over-familiar-file  src  1

Rule docs:
- over-familiar-file: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/over-familiar-file/README.md

1 finding
```
