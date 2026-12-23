Rule: a config that uses a rule's old name fails, and the error gives the line and the new name.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
    rules:
      class-cohesion: on
      cognitive-complexity: { max: 15 }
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
warp config: warp.yaml:5: project.ruleset.rules.class-cohesion: this rule is now called unrelated-methods
warp.yaml:6: project.ruleset.rules.cognitive-complexity: this rule is now called complex-function
```

```text exit
2
```
