# repeated-derivation

Report the same join on other modules' data made by hand in two or more modules.

## Why

A module's data holds links between its records: a piece's `parent` names another piece's `id`. When `outline` and
`tree` each match `parent` against `id` to find a piece's children, they do the same coordination of the domain's
data in two places. Each must change when the link does, and the copies drift apart. The domain should offer the
answer instead. A single read such as `piece.parent` is fine; the rule looks for the link itself rebuilt in more than
one place.

## Rule details

A join is a comparison, `===`, `!==`, `==` or `!=`, or a key lookup, `map[key]`, whose two sides are fields that
modules other than the reader's declare. The two fields may come from one module or from two.

```ts fragment
pieces.filter(({ parent }) => parent === piece.id); // joins Piece.parent with Piece.id
catalog.entries[line.sku]; // looks up Catalog.entries by Line.sku
piece.parent === parentId; // not a join: parentId is a plain value
```

The rule groups joins by their two fields and reports one found in more than one module.

- Each module counts once, however many of its files make the join. A join on a field of the reader's own module
  doesn't count.
- Production code only: a join in a test file, or on a field a test file declares, doesn't count.
- A comparison counts the same whichever side each field is on. A key lookup and a comparison of the same fields are
  different joins.
- A module counts only where the rule is on.

The finding names the module that should offer the join. When both fields come from one module, that module offers
it. When they come from two, the one that already imports the other offers it: a `model` that imports `config` offers a
join of `config`'s declarations with its own views. When neither imports the other,
the finding asks for a module that depends on both.

The finding sits at the first module's first site. Its value is the number of modules, its `parts` name them, and its
`details` give the owners, the module that should offer it as `offeredBy` when there is one, the kind of join, the two
fields, and each module's sites.

## Example

```yaml
root:
  ruleset: { rules: { repeated-derivation: on } }
  modules:
    domain: { dir: src/domain, exposes: all }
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

Have the module the finding names offer a function or a field that holds the answer, and call it from each module.
If that module can't take it, for example a package's types, move the join into one module the others use.

## Options

None.

## When not to use it

For a module whose data is plain records with no owner to ask, such as generated API types. Turn the rule off on the
modules that read them.
