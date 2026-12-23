Rule: a module name with a dot is refused at its own line.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
  modules:
    src: { dir: src }
    main.ts: { files: main.ts }
```

```ts src/a.ts
export const a = 1;
```

```sh
warp check
```

```text stderr
warp config: warp.yaml:6: project.main.ts: a module's name has no dots, not 'main.ts'
```

```text exit
2
```
