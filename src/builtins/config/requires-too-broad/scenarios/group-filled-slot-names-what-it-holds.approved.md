Rule: an archetype slot that its uses fill with a whole group is reported with the group's modules and packages; a group that spreads into named slots passes.

```yaml warp.yaml
project:
  ruleset: [warp:boundaries]
  modules:
    domain: { dir: src/domain }
    project: { dir: src/project }
    engine:
      dir: src/engine
      exposes: [rename]
      provides: { base: [domain, project] }
      modules:
        rename: { dir: rename, archetype: capability, dependencies: [base], test: { dependencies: [testing] } }
      archetypes:
        capability:
          requires: [domain, project]
          entry: '{name}.ts'
          test:
            requires: [testing]
            modules: { tests: { files: '*.test.ts', of: [self], dependencies: [testing] } }
    main: { files: src/main.ts, dependencies: [engine], exposes: [] }
  test:
    provides: { testing: [shared, npm:vitest] }
    modules:
      shared: { dir: src/testing }
```

```ts src/domain/names.ts
export const valid = (name: string) => name.length > 0;
```

```ts src/project/host.ts
export const host = () => ({ files: [] as string[] });
```

```ts src/engine/rename/rename.ts
import { valid } from '../../domain/names.ts';
import { host } from '../../project/host.ts';
export const rename = (name: string) => (valid(name) ? host().files : []);
```

```ts src/engine/rename/rename.test.ts
import { expect, it } from 'vitest';
import { fixture } from '../../testing/fixture.ts';
import { rename } from './rename.ts';
it('renames nothing in an empty project', () => expect(rename(fixture)).toEqual([]));
```

```ts src/main.ts
import { rename } from './engine/rename/rename.ts';
console.log(rename(process.argv[2] ?? ''));
```

```ts src/testing/fixture.ts
export const fixture = 'name';
```

```sh
warp check
```

```text stdout
warp.yaml:17 [requires-too-broad] project.engine.archetypes.capability.test.requires names testing, which its uses fill with the group project.test.provides.testing as a whole: shared, npm:vitest. Say what it needs instead: require [shared], and name npm:vitest in the dependencies of the modules that use them.

By rule and module:
  requires-too-broad  warp.yaml  1

Rule docs:
- requires-too-broad: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/requires-too-broad/README.md

1 finding
```
