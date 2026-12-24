Rule: an export is reported when nothing uses it or only tests do, and one that only its own file uses is reported as overexposed.

```yaml warp.yaml
project:
  ruleset: { rules: { dead-export: on } }
  modules:
    orders: { dir: src/orders }
    app: { files: src/main.ts, dependencies: [orders], public: true }
  test: { modules: { tests: { files: '**/*.test.ts', of: [orders] } } }
```

```ts src/orders/total.ts
export const taxRate = 0.2;
export const total = (net: number) => net * (1 + taxRate);
export const discounted = (net: number) => net * 0.9;
export const rounded = (net: number) => Math.round(net);
```

```ts src/orders/total.test.ts
import { rounded, total } from './total.ts';
console.log(rounded(1.4), total(1));
```

```ts src/orders/index.ts
export { discounted, total } from './total.ts';
```

```ts src/main.ts
import { total } from './orders/index.ts';
console.log(total(10));
```

```sh
warp check
```

```text stdout
src/orders/total.ts:3 [dead-export] src/orders/total.ts exports discounted, but nothing uses it. Delete it.
src/orders/total.ts:4 [dead-export] src/orders/total.ts exports rounded, but only tests use it. Delete it with its tests, or move it to test code if it is a test helper.

By rule and module:
  dead-export  src/orders  2

Rule docs:
- dead-export: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/dead-export/README.md

2 findings
```
