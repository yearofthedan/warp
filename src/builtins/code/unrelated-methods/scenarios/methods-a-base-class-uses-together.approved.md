Rule: methods that a base class method uses together count as linked, so a class that implements both for its base class is not reported.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:cohesion]
    rules:
      unrelated-methods: { maxLines: 4 }
  modules:
    src: { dir: src }
```

```ts src/base.ts
export abstract class Base {
  create() {
    return [...this.getGlobal(), ...this.getLocal()];
  }
  protected abstract getGlobal(): string[];
  protected abstract getLocal(): string[];
}
```

```ts src/guards.ts
import { Base } from './base.ts';

export class Guards extends Base {
  #config = ['global'];
  #container = ['local'];

  protected getGlobal() {
    return this.#config;
  }
  protected getLocal() {
    return this.#container;
  }
}
```

```sh
warp check
```

```text stdout
No findings.
```
