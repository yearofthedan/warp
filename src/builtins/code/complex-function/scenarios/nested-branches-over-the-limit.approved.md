Rule: a function over the limit is reported with its largest increments.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:cohesion]
    rules:
      complex-function: { max: 4 }
  modules:
    src: { dir: src }
```

```ts src/grade.ts
export function grade(score: number, strict: boolean) {
  if (score > 90) {
    for (const n of [1, 2]) {
      if (strict && n > 1) return 'A+';
    }
    return 'A';
  } else if (score > 50 || strict) {
    return 'B';
  } else {
    return 'C';
  }
}
```

```sh
warp check
```

```text stdout
src/grade.ts:1 [complex-function] Function grade in src/grade.ts:1 has cognitive complexity 10 (limit 4). Find the separate ideas it holds and give each a function named for what it decides. Moving code out only to lower the score hides the problem.

By rule and module:
  complex-function  src  1

Rule docs:
- complex-function: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/complex-function/README.md

1 finding
```
