Rule: a file no module claims is reported.

```yaml warp.yaml
root:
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
src/stray.ts:1 [unclaimed-file] src/stray.ts is in no module of the root, so nothing says what it may import. Add a files module to root that matches it, or move it into a module's folder.

By rule and module:
  unclaimed-file  (root)  1

1 finding
```
