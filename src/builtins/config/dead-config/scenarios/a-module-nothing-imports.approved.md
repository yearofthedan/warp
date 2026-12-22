Rule: a module that nothing imports is reported unless it writes exposes: [], and one unused folder of several is named on its own.

```yaml warp.yaml
root:
  ruleset:
    extends: [warp:boundaries]
  modules:
    legacy: { dir: src/legacy }
    features: { dir: 'src/features/*' }
    main: { files: src/main.ts, dependencies: [features], exposes: [] }
```

```ts src/legacy/report.ts
export const report = 1;
```

```ts src/features/orders/orders.ts
export const orders = 1;
```

```ts src/features/refunds/refunds.ts
export const refunds = 1;
```

```ts src/main.ts
import { orders } from './features/orders/orders.ts';

export const main = orders;
```

```sh
warp check
```

```text stdout
warp.yaml:5 [dead-config] root.legacy is open, but nothing outside src/legacy imports it. Remove the module, or write exposes: [] on it if nothing is meant to import it.
warp.yaml:6 [dead-config] root.features holds src/features/refunds, but nothing outside src/features/refunds imports it. Remove src/features/refunds, or import it where it is needed.

By rule and module:
  dead-config  warp.yaml  2

2 findings
```
