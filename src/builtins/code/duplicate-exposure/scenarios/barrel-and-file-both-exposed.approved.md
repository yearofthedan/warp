Rule: a module that exposes both a barrel and a file it re-exports is reported.

```yaml warp.yaml
project:
  ruleset:
    rules: { duplicate-exposure: on }
  modules:
    domain: { dir: src/domain, exposes: { files: [index.ts, order.ts] } }
    ui: { dir: src/ui, dependencies: [domain], exposes: [] }
```

```ts src/domain/order.ts
export const order = (id: string) => ({ id });
```

```ts src/domain/index.ts
export { order } from './order.ts';
```

```ts src/ui/view.ts
import { order } from '../domain/index.ts';
import { order as again } from '../domain/order.ts';
export const view = () => [order('a'), again('b')];
```

```sh
warp check
```

```text stdout
src/domain/index.ts:1 [duplicate-exposure] src/domain/index.ts (project.domain src/domain) re-exports src/domain/order.ts, which src/domain also exposes, so importers have two ways to the same names. Pick one way in: stop re-exporting it, or take it off what src/domain exposes.

By rule and module:
  duplicate-exposure  src/domain  1

Rule docs:
- duplicate-exposure: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/duplicate-exposure/README.md

1 finding
```
