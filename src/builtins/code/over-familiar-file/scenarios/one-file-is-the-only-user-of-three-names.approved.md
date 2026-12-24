Rule: a file is reported when one other file is the only user of three of its names, and a helper that several files use is not.

```yaml warp.yaml
project:
  ruleset: [warp:coupling]
  modules:
    graph: { dir: src/graph }
```

```ts src/graph/cards.ts
export const place = (id: string) => `place ${id}`;
export const push = (id: string) => `push ${id}`;
export const setFocus = (id: string) => `focus ${id}`;
```

```ts src/graph/labels.ts
export const short = (text: string) => text.slice(0, 9);
export const upper = (text: string) => text.toUpperCase();
export const quoted = (text: string) => `"${text}"`;
```

```ts src/graph/graph.ts
import { place, push, setFocus } from './cards.ts';
import { quoted, short, upper } from './labels.ts';
export const moveTo = (id: string) => [setFocus(id), push(id), place(id), quoted(upper(short(id)))];
```

```ts src/graph/print.ts
import { quoted, short, upper } from './labels.ts';
export const print = (id: string) => quoted(upper(short(id)));
```

```sh
warp check
```

```text stdout
src/graph/cards.ts:1 [over-familiar-file] src/graph/graph.ts is the only file that uses 3 names from src/graph/cards.ts: place, push, setFocus. Its limit here is 2. Join the two files, or move the code that calls these names in beside them and export the result.

By rule and module:
  over-familiar-file  src/graph  1

Rule docs:
- over-familiar-file: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/over-familiar-file/README.md

1 finding
```
