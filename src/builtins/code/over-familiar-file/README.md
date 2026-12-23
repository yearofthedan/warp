# over-familiar-file

Report a file when more of its functions and values than `max` are used by one other file and no other.

Cutting a file in two makes each half smaller, but if one half still calls ten functions from the other, a reader needs
both open to follow either, and a change to one often means a change to both. A shared helper is different: several files
use it, so it stands on its own.

## Example

```yaml
project:
  ruleset: [warp:coupling]
  modules:
    graph: { dir: src/graph }
```

Incorrect code, where only `graph.ts` uses the names from `cards.ts`:

```ts fragment
// src/graph/cards.ts
export const place = (graph: Graph) => { /* ... */ };
export const push = (graph: Graph, id: string) => { /* ... */ };
export const setFocus = (graph: Graph, id: string) => { /* ... */ };
```

```ts fragment
// src/graph/graph.ts
import { place, push, setFocus } from './cards.ts';

export const moveTo = (graph: Graph, id: string) => {
  setFocus(graph, id);
  push(graph, id);
  place(graph);
};
```

```text
src/graph/cards.ts:2 [over-familiar-file] src/graph/graph.ts is the only file that uses 3 names from src/graph/cards.ts: place, push, setFocus. Its limit here is 2. Join the two files, or move the code that calls these names in beside them and export the result.
```

Correct code: `moveTo` sits with the steps it calls, and `graph.ts` imports one name.

```ts fragment
// src/graph/cards.ts
const place = (graph: Graph) => { /* ... */ };
const push = (graph: Graph, id: string) => { /* ... */ };
const setFocus = (graph: Graph, id: string) => { /* ... */ };

export const moveTo = (graph: Graph, id: string) => {
  setFocus(graph, id);
  push(graph, id);
  place(graph);
};
```

## How to fix

| The two files | Fix |
| --- | --- |
| Hold one idea | Join them. |
| Hold two ideas, cut in the wrong place | Move the code that calls the names in beside them, and export the result. |
| Are in different folders | Move the names to the file that uses them, or to a file beside it. |

If joining them sets off [`unrelated-file-parts`](../unrelated-file-parts/README.md), the groups it names are a better
place to cut.

## What counts

- Functions, classes and constants count. Types and re-exports don't.
- A name that a second file uses doesn't count, even when that file only passes it on. A test is a user too, since code
  with tests of its own can be understood on its own.
- A name that the user only passes on doesn't count, because you can follow one file without the other. A file passes a
  name on in two ways:
  - It puts the name in an object, as in `{ list }`.
  - It calls the name as the whole body of a function, as in `list: () => list(setup)`. Each argument must be a plain
    name, a `this` field such as `this.setup`, or a spread of one. A call that works out an argument, as in
    `list(setup.dir)`, counts, and so does one in a callback, as in `setups.map((setup) => list(setup))`.

  If the user also uses the name in any other way, it counts.
- A use through a barrel counts for the file that declares the name, and each name used through a namespace import counts.
- When a file exports an object of functions, each function called on it counts: `cards.place()` and `cards.push()` are
  two names. Reading a value from an object, as from a table, counts the object once. So does taking functions out of it
  first, as in `const { place, push } = cards`.
- A file that something loads whole, with `import()` or for its side effects, isn't judged.
- The limit is read at the file whose names are used. A test file is never reported, either as that file or as the one
  user.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `max` | `2` | The most names that one file may be the only user of. |

## When not to use it

For a module of helpers that are independent of each other.
[`warp:toolkit`](../../../../docs/config.md#rulesets) turns it off there.
