Rule: a test module opens each module its of names, by dotted path from anywhere, and self opens the module that declares it, nested test modules included.

```yaml warp.yaml
project:
  ruleset:
    rules: { import-outside-reach: on }
  modules:
    orders:
      dir: src/orders
      exposes: [pricing]
      modules:
        pricing: { dir: pricing, exposes: { files: index.ts } }
  test:
    modules:
      integration: { dir: src/tests/integration, of: [orders.pricing] }
      contract: { dir: src/tests/contract, dependencies: [orders] }
      kit:
        dir: src/tests/kit
        modules:
          steps: { files: '*.steps.ts', of: [self] }
```

```ts src/orders/pricing/index.ts
export const price = 1;
```

```ts src/orders/pricing/rates.ts
export const rate = 2;
```

```ts src/tests/integration/pricing.test.ts
import { rate } from '../../orders/pricing/rates.ts';

export const checked = rate;
```

```ts src/tests/contract/pricing.test.ts
import { price } from '../../orders/pricing/index.ts';
import { rate } from '../../orders/pricing/rates.ts';

export const checked = price + rate;
```

```ts src/tests/kit/base.ts
export const base = 1;
```

```ts src/tests/kit/order.steps.ts
import { base } from './base.ts';

export const step = base;
```

```sh
warp check
```

```text stdout
src/tests/contract/pricing.test.ts:2 [import-outside-reach] src/tests/contract/pricing.test.ts (project.contract src/tests/contract) imports src/orders/pricing/rates.ts (project.orders.pricing src/orders/pricing), which src/orders/pricing keeps private (it exposes { files: [index.ts] }). Import what src/orders/pricing exposes instead. Or, if src/orders/pricing/rates.ts should be public, add 'rates.ts' to the files of project.orders.pricing.exposes (warp.yaml:9). Or, to test inside src/orders/pricing, add orders.pricing to project.contract.of.

By rule and module:
  import-outside-reach  src/tests/contract  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

1 finding
```
