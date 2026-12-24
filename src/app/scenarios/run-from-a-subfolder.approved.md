Rule: run from a subfolder, warp takes the nearest warp.yaml above it and checks the whole project, with paths from the project root.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
  modules:
    ui: { dir: src/ui, exposes: [] }
    domain: { dir: src/domain }
```

```ts src/domain/order.ts
export const order = 1;
```

```ts src/ui/a.ts
import { order } from '../domain/order.ts';

export const a = order;
```

```sh
cd src/ui && warp check
```

```text stdout
src/ui/a.ts:1 [import-outside-reach] src/ui/a.ts (project.ui src/ui) imports src/domain/order.ts (project.domain src/domain), which is outside ui's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add domain to project.ui.dependencies (warp.yaml:5).

By rule and module:
  import-outside-reach  src/ui  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

1 finding
```
