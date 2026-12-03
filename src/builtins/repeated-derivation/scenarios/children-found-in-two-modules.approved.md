Rule: a join on one module's data that two other modules each make is reported once, at the first module's first site; a single module's join and a join on a plain value pass.

```yaml warp.yaml
root:
  ruleset: { rules: { repeated-derivation: on } }
  modules:
    domain: { dir: src/domain, exposes: all }
    outline: { dir: src/outline, dependencies: [domain] }
    tree: { dir: src/tree, dependencies: [domain] }
    search: { dir: src/search, dependencies: [domain] }
```

```ts src/domain/piece.ts
export interface Piece {
  id: string;
  parent: string | null;
  title: string;
}

export const siblingCount = (pieces: Piece[], parentId: string): number =>
  pieces.filter((piece) => piece.parent === parentId).length;
```

```ts src/outline/outline.ts
import type { Piece } from '../domain/piece.ts';

export const outline = (pieces: Piece[], piece: Piece): Piece[] => pieces.filter(({ parent }) => parent === piece.id);
```

```ts src/tree/tree.ts
import type { Piece } from '../domain/piece.ts';

export const branch = (pieces: Piece[], piece: Piece): Piece[] =>
  pieces.filter((child) => child.parent === piece.id);
```

```ts src/search/search.ts
import type { Piece } from '../domain/piece.ts';

export const titled = (pieces: Piece[], title: string): Piece | undefined =>
  pieces.find((piece) => piece.title === title);

export const sameTitle = (one: Piece, other: Piece): boolean => one.title === other.title;
```

```sh
warp check
```

```text stdout
src/outline/outline.ts:3 [repeated-derivation] 2 modules each match Piece.id against Piece.parent: src/outline and src/tree. They each do the same coordination of src/domain's data by hand, so each must change when it does, and the copies can drift apart. src/domain should offer it, as a function or a field that holds the answer, for each to call.

By rule and module:
  repeated-derivation  src/outline  1

1 finding
```
