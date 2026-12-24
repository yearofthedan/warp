Rule: an archetype used inside an inline module is told to require what sits above that module.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
  modules:
    domain: { dir: src/domain }
    area:
      dir: src/area
      exposes: []
      modules:
        comps: { dir: '*', archetype: comp }

archetypes:
  comp:
    exposes: []
    modules:
      logic: { files: '*.ts', exposes: [] }
```

```ts src/domain/order.ts
export const order = 1;
```

```ts src/area/a/a.ts
import { order } from '../../domain/order.ts';

export const a = order;
```

```sh
warp check
```

```text stdout
src/area/a/a.ts:1 [import-outside-reach] src/area/a/a.ts (logic of comp src/area/a) imports src/domain/order.ts (project.domain src/domain), which is outside logic's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add domain to comp.requires (warp.yaml:13), bound in the dependencies of project.area.comps and add domain to comp.logic.dependencies (warp.yaml:16).

By rule and module:
  import-outside-reach  src/area/a:logic  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

1 finding
```
