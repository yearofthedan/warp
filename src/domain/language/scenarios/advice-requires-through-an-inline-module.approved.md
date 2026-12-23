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
src/area/a/a.ts:1 [import-outside-reach] src/area/a/a.ts (logic of comp src/area/a) imports src/domain/order.ts (project.domain src/domain), which is outside logic's reach. Add domain to comp.requires (warp.yaml:13), bound in the dependencies of project.area.comps and add domain to comp.logic.dependencies (warp.yaml:16), or move the code.

By rule and module:
  import-outside-reach  src/area/a:logic  1

1 finding
```
