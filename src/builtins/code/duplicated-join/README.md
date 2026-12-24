# duplicated-join

Report the same join on other modules' data made by hand in two or more modules.

A module's data holds links between its records: a piece's `parent` names another piece's `id`. When `outline` and
`tree` each match `parent` against `id` to find a piece's children, both must change when the link does, and the copies
drift apart. The domain should offer the answer instead.

## Example

```yaml
project:
  ruleset: { rules: { duplicated-join: on } }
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
src/outline/outline.ts:3 [duplicated-join] 2 modules each match Piece.id against Piece.parent: src/outline and src/tree. They each do the same coordination of src/domain's data by hand, so each must change when it does, and the copies can drift apart. src/domain should offer it, as a function or a field that holds the answer, for each to call.
  src/outline: src/outline/outline.ts:3
  src/tree: src/tree/tree.ts:4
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

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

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
- A comparison or lookup that uses a field of a module where the rule is off doesn't count, wherever it is written.
- A join in a test file, or on a field a test file declares, doesn't count.

The finding's value is the number of modules.

## When not to use it

For a module whose data any module may compare with, or whose data has no owner to ask. Turn the rule off on that module,
and no join on its data is reported:

- **Shared values**, such as design tokens. `state.theme === THEME.DARK` checks a setting, and any module may do it.
  [`warp:toolkit`](../../../../docs/config.md#rulesets) turns the rule off for such a module.
- **Plain records**, such as generated API types. Write `ruleset: { rules: { duplicated-join: off } }` on the module
  that declares the types.

Turning the rule off on a module also hides any join on its data that should have an owner.
