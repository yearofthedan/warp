Rule: functions bundled into one object count one by one when they are called on it, and a table counts once.

```yaml warp.yaml
project:
  ruleset: [warp:coupling]
  modules:
    app: { files: src/app.ts, dependencies: [cards] }
    cards: { dir: src/cards }
```

```ts src/cards/cards.ts
const place = (id: string) => `place ${id}`;
const push = (id: string) => `push ${id}`;
const setFocus = (id: string) => `focus ${id}`;
export const cards = { place, push, setFocus };
```

```ts src/cards/sizes.ts
export const sizes = { small: 1, medium: 2, large: 3 };
```

```ts src/app.ts
import { cards } from './cards/cards.ts';
import { sizes } from './cards/sizes.ts';
export const moveTo = (id: string) => [cards.setFocus(id), cards.push(id), cards.place(id)];
export const total = sizes.small + sizes.medium + sizes.large;
```

```sh
warp check
```

```text stdout
src/cards/cards.ts:4 [over-familiar-file] src/app.ts is the only file that uses 3 names from src/cards/cards.ts: cards.place, cards.push, cards.setFocus. Its limit here is 2. Move them to src/app.ts or a file beside it, or move the code that calls them in beside them and export the result.

By rule and module:
  over-familiar-file  src/cards  1

Rule docs:
- over-familiar-file: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/over-familiar-file/README.md

1 finding
```
