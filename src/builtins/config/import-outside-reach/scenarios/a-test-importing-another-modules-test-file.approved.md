Rule: a test that imports another module's test file is told the file is kept for that module's tests.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    log: { dir: src/log, test: { modules: { tests: { files: '*.test.ts', of: [self] } } } }
    ui:
      dir: src/ui
      exposes: []
      dependencies: [log]
      test: { modules: { tests: { files: '*.test.ts', of: [self], dependencies: [log] } } }
```

```ts src/log/log.ts
export const log = 1;
```

```ts src/log/log.test.ts
import { log } from './log.ts';

export const seed = log;
```

```ts src/ui/ui.ts
import { log } from '../log/log.ts';

export const ui = log;
```

```ts src/ui/ui.test.ts
import { seed } from '../log/log.test.ts';

export const t = seed;
```

```sh
warp check
```

```text stdout
src/ui/ui.test.ts:1 [import-outside-reach] src/ui/ui.test.ts (test module tests of project.ui src/ui) imports src/log/log.test.ts (test module tests of project.log src/log), which src/log keeps for its own tests. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add tests to project.log.test.exposes (warp.yaml:5).
warp.yaml:10 [dead-config] project.ui.tests.dependencies names log, but nothing in src/ui:tests imports through it. Remove it.

By rule and module:
  dead-config           warp.yaml     1
  import-outside-reach  src/ui:tests  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md
- dead-config: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/dead-config/README.md

2 findings
```
