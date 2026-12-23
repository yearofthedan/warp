# repeated-derivation

Report the same join on other modules' data made by hand in two or more modules.

A module's data holds links between its records: a piece's `parent` names another piece's `id`. When `outline` and
`tree` each match `parent` against `id` to find a piece's children, both must change when the link does, and the copies
drift apart. The domain should offer the answer instead.

## Example

```yaml
project:
  ruleset: { rules: { repeated-derivation: on } }
  modules:
    domain: { dir: src/domain }
    outline: { dir: src/outline, dependencies: [domain] }
    tree: { dir: src/tree, dependencies: [domain] }
```

Incorrect code, each module finding a piece's children:

```ts fragment
// src/outline/outline.ts
export const outline = (pieces: Piece[], piece: Piece) => pieces.filter(({ parent }) => parent === piece.id);

// src/tree/tree.ts
export const branch = (pieces: Piece[], piece: Piece) => pieces.filter((child) => child.parent === piece.id);
```

```text
src/outline/outline.ts:3 [repeated-derivation] 2 modules each match Piece.id against Piece.parent: src/outline and src/tree. They each do the same coordination of src/domain's data by hand, so each must change when it does, and the copies can drift apart. src/domain should offer it, as a function or a field that holds the answer, for each to call.
```

Correct code: the domain answers, and both call it.

```ts fragment
// src/domain/piece.ts
export const childrenOf = (pieces: Piece[], piece: Piece) => pieces.filter((child) => child.parent === piece.id);
```

## How to fix

Have the module the finding names offer a function or a field that holds the answer, and call it from each module. If
that module can't take it, for example a package's types, move the join into one module the others use.

The finding names the module that declares both fields. When they come from two modules, it names the one that already
imports the other. When neither does, it asks for a module that depends on both.

## What counts

A join is a comparison, `===`, `!==`, `==` or `!=`, or a key lookup, `map[key]`, whose two sides are fields that modules
other than the reader's declare:

```ts fragment
pieces.filter(({ parent }) => parent === piece.id); // joins Piece.parent with Piece.id
catalog.entries[line.sku]; // looks up Catalog.entries by Line.sku
piece.parent === parentId; // not a join: parentId is a plain value
```

- Comparisons of the same two fields match, whichever side each is on. A key lookup and a comparison of the same fields
  are different joins.
- Each module counts once, however many of its files make the join, and only where the rule is on.
- A join in a test file, or on a field a test file declares, doesn't count.

The finding's value is the number of modules.

## When not to use it

For a module whose data is plain records with no owner to ask, such as generated API types. Turn the rule off on the
modules that read them.
