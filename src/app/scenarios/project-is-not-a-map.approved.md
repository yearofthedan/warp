Rule: a project that is not a map of modules is refused at its line.

```yaml warp.yaml
project: 3
```

```ts src/a.ts
export const a = 1;
```

```sh
warp check
```

```text stderr
warp config: warp.yaml:1: project: expected a mapping, project: { modules: ... }
```

```text exit
2
```
