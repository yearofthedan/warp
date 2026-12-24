Rule: a relative import that resolves to no file is reported.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    ui: { dir: src/ui, exposes: [] }
```

```ts src/ui/card.ts
export const card = 1;
```

```ts src/ui/view.ts
import { card } from './crad.ts';
export const view = card;
```

```sh
warp check
```

```text stdout
src/ui/view.ts:1 [unresolved-import] ./crad.ts from src/ui/view.ts resolves to no file. Fix the path, or add the file it names.

By rule and module:
  unresolved-import  src/ui  1

Rule docs:
- unresolved-import: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/unresolved-import/README.md

1 finding
```
