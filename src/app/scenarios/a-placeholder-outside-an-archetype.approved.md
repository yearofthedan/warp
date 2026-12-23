Rule: {name} outside an archetype is refused at the pattern's line, since nothing captures it.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
  modules:
    main: { files: 'src/{name}.ts' }
```

```ts src/a.ts
export const a = 1;
```

```sh
warp check
```

```text stderr
warp config: warp.yaml:5: project.main.files: 'src/{name}.ts' names {name}, which (project) doesn't capture
```

```text exit
2
```
