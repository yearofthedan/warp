# over-familiar-file

Report a file when one other file is the only user of more than `max` of its functions and values, and calls two or more
of them in the same function.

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

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

- Functions, classes and constants count. Types and re-exports don't.
- A name that a second file uses doesn't count. A test is a user too, since code with its own tests can be understood
  alone.
- At least one function in the user must call two or more of the names. Reading a constant or creating a class with `new`
  isn't a call. A facade, proxy or adapter whose functions each call one name isn't reported, because you can follow each
  file without the other.
- A function passed straight to a call, as in `orders.map((order) => total(order))`, is part of the function around it.
  Any other nested function, such as one in an object or a `const`, is a function of its own. Code outside any function
  is left out.
- A use through a barrel counts for the file that declares the name, and each name used through a namespace import counts.
- A class counts once, whichever of its methods are called, and so does a function that returns an object.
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
