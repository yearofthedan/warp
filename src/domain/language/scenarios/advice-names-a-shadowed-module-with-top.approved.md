Rule: when a nearer module shares a name, the advice names the outer one with top.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
  modules:
    core: { dir: src/core }
    feat:
      dir: src/feat
      exposes: []
      modules:
        core: { dir: core }
        leaf: { files: leaf.ts, dependencies: [core], exposes: [] }
```

```ts src/core/a.ts
export const a = 1;
```

```ts src/feat/core/b.ts
export const b = 1;
```

```ts src/feat/leaf.ts
import { a } from '../core/a.ts';
import { b } from './core/b.ts';

export const leaf = a + b;
```

```sh
warp check
```

```text stdout
src/feat/leaf.ts:1 [import-outside-reach] src/feat/leaf.ts (leaf of project.feat src/feat) imports src/core/a.ts (project.core src/core), which is outside leaf's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add top.core to project.feat.leaf.dependencies (warp.yaml:11). (+1 more in reach)

By rule and module:
  import-outside-reach  src/feat:leaf  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

1 finding
```
