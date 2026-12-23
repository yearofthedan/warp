Rule: a file loaded with import() has every export used, and a file that uses what it re-exports counts as a user.

```yaml warp.yaml
project:
  ruleset: { rules: { dead-export: on } }
  modules:
    orders: { dir: src/orders }
    app: { files: src/main.ts, dependencies: [orders], public: true }
```

```ts src/orders/late.ts
export const late = () => 1;
```

```ts src/orders/price.ts
export const price = () => 2;
```

```ts src/orders/index.ts
import { price } from './price.ts';
export { price };
export const total = () => price() + 1;
```

```ts src/main.ts
import { total } from './orders/index.ts';
const { late } = await import('./orders/late.ts');
console.log(total(), late());
```

```sh
warp check
```

```text stdout
No findings.
```
