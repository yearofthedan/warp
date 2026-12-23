Rule: a config with the top-level key `root` is told to rename it to `project`.

```yaml warp.yaml
root:
  ruleset: [warp:boundaries]
  modules:
    src: { dir: src, public: true }
```

```ts src/a.ts
export const a = 1;
```

```sh
warp check
```

```text stderr
warp config: warp.yaml:1: root: unknown key; rename it to project
```

```text exit
2
```
