Rule: a test module on the project names the modules it tests, or is inherited, because the project has no self.

```yaml warp.yaml
project:
  ruleset: [warp:boundaries]
  modules:
    domain: { dir: src/domain, public: true }
  test:
    modules:
      tests: { files: 'src/**/*.test.ts', of: [self] }
```

```ts src/domain/order.ts
export const total = 1;
```

```sh
warp check
```

```text stderr
warp config: warp.yaml:7: project.tests.of: 'self': the project is not a module, so it has no self. Name the modules these files test, or add inherited: true to give each module its own copy, with files relative to the module's folder
```

```text exit
2
```
