Rule: an extends that names no ruleset is refused, listing the rulesets there are.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries, strict]
  modules:
    src: { dir: src }

rulesets:
  strickt:
    rules: { file-cycle: on }
```

```ts src/a.ts
export const a = 1;
```

```sh
warp check
```

```text stderr
warp config: warp.yaml:3: project.ruleset.extends: 'strict' is no ruleset; extend warp:boundaries, warp:cohesion, warp:cohesion:opinionated, warp:coupling, warp:exposure, warp:toolkit, warp:wiring, warp:test, strickt
warp.yaml:8: rulesets.strickt: nothing extends it; a named ruleset applies through a ruleset's extends
```

```text exit
2
```
