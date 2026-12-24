Rule: each loop between sibling modules is reported once, at its first import.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    domain: { dir: src/domain, dependencies: [infra] }
    infra: { dir: src/infra, dependencies: [domain] }
```

```ts src/domain/order.ts
import { connect } from '../infra/db.ts';
export const order = () => connect();
```

```ts src/infra/db.ts
import { order } from '../domain/order.ts';
export const connect = () => 1;
export const load = () => order();
```

```sh
warp check
```

```text stdout
src/domain/order.ts:1 [file-cycle] src/domain/order.ts and src/infra/db.ts import each other in a loop: src/domain/order.ts:1 imports src/infra/db.ts, src/infra/db.ts:1 imports src/domain/order.ts. Break it at one of these imports: move what both need into a file they both import, or invert one import.
src/domain/order.ts:1 [module-cycle] src/domain and src/infra import each other in a loop: src/domain -> src/infra (src/domain/order.ts:1 imports src/infra/db.ts), src/infra -> src/domain (src/infra/db.ts:1 imports src/domain/order.ts). Break it at one of these imports: move what both sides need into a module they both use, or have the inner module own an interface that the outer one implements.

By rule and module:
  file-cycle    src/domain  1
  module-cycle  src/domain  1

Rule docs:
- file-cycle: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/file-cycle/README.md
- module-cycle: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/module-cycle/README.md

2 findings
```
