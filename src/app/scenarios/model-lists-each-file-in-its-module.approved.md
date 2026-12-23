Rule: model prints the modules the config finds and the files in each.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
  modules:
    domain: { dir: src/domain }
    ui: { dir: src/ui, dependencies: [domain] }
```

```ts src/domain/order.ts
export const order = 1;
```

```ts src/ui/view.ts
import { order } from '../domain/order.ts';
export const view = order;
```

```ts src/stray.ts
export const stray = 1;
```

```sh
warp model
```

```text stdout
project
  loose: src/stray.ts
  src/domain  domain: project.domain, 1 file
  src/ui  ui: project.ui, 1 file

2 modules, 3 files, 1 loose.
```
