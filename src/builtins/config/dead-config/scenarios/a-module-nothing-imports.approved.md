Rule: a module that nothing imports is reported unless it writes public: true or exposes: [], and one unused folder of several is named on its own.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    legacy: { dir: src/legacy }
    features: { dir: 'src/features/*' }
    main: { files: src/main.ts, dependencies: [features], public: true }
    plugin: { files: src/plugin.ts, exposes: [] }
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

```ts src/plugin.ts
export const plugin = 1;
```

```sh
warp check
```

```text stdout
warp.yaml:5 [dead-config] project.legacy is open, but nothing outside src/legacy imports it. Remove the module, write public: true on it if something outside the project uses it, or write exposes: [] if nothing is meant to import it.
warp.yaml:6 [dead-config] project.features holds src/features/refunds, but nothing outside src/features/refunds imports it. Remove src/features/refunds, or import it where it is needed.

By rule and module:
  dead-config  warp.yaml  2

Rule docs:
- dead-config: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/dead-config/README.md

2 findings
```
