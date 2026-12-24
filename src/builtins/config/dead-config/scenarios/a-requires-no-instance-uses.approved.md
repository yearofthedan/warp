Rule: an input no instance imports through is reported once, on the archetype's requires, not on each binding.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries]
  modules:
    log: { dir: src/log }
    main: { files: src/main.ts, dependencies: [cards, log], exposes: [] }
    cards: { dir: 'src/cards/*', archetype: card, dependencies: [log] }

archetypes:
  card:
    requires: [log]
    exposes: [logic]
    modules:
      logic: { files: '*.ts', dependencies: [log, sub.logic] }
      sub: { dir: '*', archetype: card, dependencies: [log] }
```

```ts src/log/log.ts
export const log = 1;
```

```ts src/main.ts
import { a } from './cards/a/a.ts';
import { log } from './log/log.ts';

export const main = a + log;
```

```ts src/cards/a/a.ts
import { b } from './b/b.ts';

export const a = b;
```

```ts src/cards/a/b/b.ts
export const b = 1;
```

```sh
warp check
```

```text stdout
warp.yaml:11 [dead-config] card.requires names log, but nothing in src/cards/a, src/cards/a/b imports through it. Remove it, with its binding at each use.

By rule and module:
  dead-config  warp.yaml  1

Rule docs:
- dead-config: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/dead-config/README.md

1 finding
```
