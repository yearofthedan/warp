Rule: when one use of an archetype has a test that imports more than the archetype's tests reach, the advice extends that use's test.dependencies.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    ports: { dir: src/ports }
    move: { dir: src/move, archetype: capability, test: { dependencies: [ports] } }
    rename: { dir: src/rename, archetype: capability }
archetypes:
  capability:
    exposes: []
    test:
      modules: { tests: { files: '*.test.ts' } }
```

```ts src/ports/node-filesystem.ts
export const read = (path: string): string => path;
```

```ts src/move/move.test.ts
import { read } from '../ports/node-filesystem.ts';

export const moved = read('a.ts');
```

```ts src/rename/rename.test.ts
import { read } from '../ports/node-filesystem.ts';

export const renamed = read('a.ts');
```

```sh
warp check
```

```text stdout
src/rename/rename.test.ts:1 [import-outside-reach] src/rename/rename.test.ts (test module tests of capability src/rename) imports src/ports/node-filesystem.ts (project.ports src/ports), which is outside tests's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add ports to project.rename.test.dependencies (warp.yaml:7).

By rule and module:
  import-outside-reach  src/rename:tests  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

1 finding
```
