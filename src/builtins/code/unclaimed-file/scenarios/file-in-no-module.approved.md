Rule: a file no module claims is reported.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    domain: { dir: src/domain, exposes: [] }
```

```ts src/domain/order.ts
export const order = (id: string) => ({ id });
```

```ts src/stray.ts
export const stray = 1;
```

```sh
warp check
```

```text stdout
src/stray.ts:1 [unclaimed-file] src/stray.ts is in no module of the project, so nothing says what it may import. Add a files module to project that matches it, or move it into a module's folder.

By rule and module:
  unclaimed-file  (project)  1

Rule docs:
- unclaimed-file: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/unclaimed-file/README.md

1 finding
```
