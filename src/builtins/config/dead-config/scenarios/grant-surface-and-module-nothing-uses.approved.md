Rule: a dependency, a surface or a module that nothing uses, and an exposes that repeats the default, are reported against the config.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:exposure]
  modules:
    domain: { dir: src/domain, exposes: all }
    ports: { dir: src/ports, exposes: { files: [store.ts] }, dependencies: [domain, npm:zod] }
    styles: { files: 'src/*.css' }
```

```ts src/domain/order.ts
export type Order = { id: string };
```

```ts src/ports/store.ts
import type { Order } from '../domain/order.ts';
export type Store = { save(order: Order): void };
```

```sh
warp check
```

```text stdout
warp.yaml:6 [dead-config] project.ports.dependencies names npm:zod, but nothing in src/ports imports through it. Remove it.
warp.yaml:6 [dead-config] project.ports exposes: { files: [store.ts] }, but nothing outside src/ports imports it. Write exposes: [] in its place, or use the module where it is needed.
warp.yaml:5 [dead-config] project.domain exposes: all, which is what a module does without exposes. Remove it, or list what other modules may import.
warp.yaml:7 [dead-config] project.styles matches no files: files: 'src/*.css' finds nothing in the project. Fix the pattern, or remove the module.
src/ports/store.ts:2 [dead-export] src/ports/store.ts exports Store, but nothing uses it. Delete it.
src/ports/store.ts:2 [unneeded-exposure] src/ports/store.ts exports Store on src/ports's surface, but nothing outside src/ports imports it. Stop exporting it from src/ports/store.ts, or keep the file off the surface.

By rule and module:
  dead-config        warp.yaml  4
  dead-export        src/ports  1
  unneeded-exposure  src/ports  1

Rule docs:
- dead-config: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/dead-config/README.md
- dead-export: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/dead-export/README.md
- unneeded-exposure: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/unneeded-exposure/README.md

6 findings
```
