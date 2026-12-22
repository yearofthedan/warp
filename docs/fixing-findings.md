# Fixing findings

**Audience:** anyone, person or agent, with a warp finding to fix.
**Purpose:** how to read a finding as a question about the design, and how to choose between fixing the code,
changing the config and making an exception.

## Read the finding

```text
src/utils/slug.ts:1 [import-outside-reach] src/utils/slug.ts (root.utils src/utils) imports src/db/client.ts (root.db src/db), which is outside utils's reach. Add db to root.utils.dependencies (warp.yaml:4), or move the code.
```

| Part | Here | Means |
| --- | --- | --- |
| Location | `src/utils/slug.ts:1` | The file and line to change, for a code fix. |
| Rule | `[import-outside-reach]` | The rule that reports it. Its page is in [the rules table](rules.md). |
| Each file's module | `(root.utils src/utils)` | The module's path from its archetype or the root, then its folder. |
| Why | `outside utils's reach` | Why the config refuses the import. |
| Fixes | `Add db to root.utils.dependencies (warp.yaml:4), or move the code.` | A config change that would let the import through, at its line in `warp.yaml`, then the code fix. When none exists, the message says the import or the structure is wrong. |

`diff` puts `new:` or `worse (was N):` in front of the line. The `json` reporter gives the same finding with `key`,
`value` and `details`, which [rules.md](rules.md#findings) describes.

## Read it as a question about the design

A finding says the code and the config disagree, and asks why. It is a question about the design, not a number to get
under. Answer it from the uses: list each consumer of what the finding names, with its file and line, and question
each one. These questions find most problems:

- **Is the consumer rebuilding something another module should hand it?** Two modules that compute the same thing
  from a third module's data are doing that module's work.
- **Do production code and test code bleed into each other?** A module's tests depend only on what the module itself
  may depend on, so they keep the dependency direction too. A core module that declares a port tests against a fake of
  that port, kept beside it. Tests against the real adapter are the adapter's contract tests, in the adapter's module.
- **Does `warp.yaml` match the code?** A missing boundary counts unrelated code as one module. A boundary that isn't
  real splits one idea across two modules, and every use between them shows up as a finding.

Fix what the answers find, then ask the questions again of what remains: each fix can uncover the next problem.

For example, `export-consumers` flags a member of the `Order` class:

```text
src/orders/order.ts:3 [export-consumers] Order#items, exported by src/orders, is used across 4 boundaries: src/billing, src/invoices, src/reports and src/shipping. Its limit here is 3. Give its consumers one way in, or move it to a module meant to be shared and turn export-consumers off there.
```

Its four consumers each answer differently:

```ts fragment
// src/billing/charge.ts:8 and src/invoices/render.ts:21: both rebuild the total
const total = order.items.reduce((sum, item) => sum + item.price * item.quantity, 0);

// src/reports/orderHistory.ts:5: reads the order's own history, so it belongs in orders
const lines = order.items.map((item) => `${item.sku} x${item.quantity}`);

// src/shipping/parcel.ts:12: packs the items, which is shipping's own job
const parcel = pack(order.items);
```

- `billing` and `invoices` rebuild the same total, so `orders` offers `order.total()` and both call it.
- `reports/orderHistory.ts` is part of orders that the config placed elsewhere, so it moves into `src/orders`.
- `shipping` is a use the design intends.

`Order#items` then has one consumer outside `orders`, and the code fixes have settled the finding.

When a finding is about one import, such as `import-outside-reach`, the same choice is smaller. **The code is wrong**
when the import breaks the design: the domain reaching a database client, a utility reaching into an API handler.
Move the code that needs the dependency into a module that may have it, or pass the dependency in from outside.
**The config is wrong** when the design has changed and the import is how it should be now. Change the config in the
same change as the code, so the reviewer sees both. For the finding at the top of this page, `utils` reading the
database is a design change, so the usual fix is in the code: `slug.ts` takes the value it needs as a parameter, and
`api` passes it in.

## Fixes by rule

| Rule | Fix in the code | Fix in the config |
| --- | --- | --- |
| [`unclaimed-file`](../src/builtins/code/unclaimed-file/README.md) | Move the file into a module's folder. | Add a module that matches it. |
| [`unresolved-import`](../src/builtins/code/unresolved-import/README.md) | Fix the path, or add the file it names. | Nothing: the code is wrong. |
| [`import-outside-reach`](../src/builtins/config/import-outside-reach/README.md) | Import what the module exposes, or move the code. | Add the module to the importer's `dependencies`, or widen what the target exposes. |
| [`package-outside-reach`](../src/builtins/config/package-outside-reach/README.md) | Move the package import into a module that lists it. | Add `npm:name` to the importer's `dependencies`. |
| [`module-cycle`](../src/builtins/code/module-cycle/README.md), [`file-cycle`](../src/builtins/code/file-cycle/README.md) | Move what both sides need into a module or file they both use, or invert one import. | Turn `module-cycle` off on the module that holds modules meant to use each other. |
| [`surface-overlap`](../src/builtins/code/surface-overlap/README.md) | Delete the barrel's re-export. | Expose only the barrel. |
| [`cross-module-reexport`](../src/builtins/code/cross-module-reexport/README.md) | Have importers import the other module directly. | Move the other module inside the one that re-exports it. |
| [`file-cohesion`](../src/builtins/code/file-cohesion/README.md), [`class-cohesion`](../src/builtins/code/class-cohesion/README.md), [`function-cohesion`](../src/builtins/code/function-cohesion/README.md) | Split along the groups the message names. | Turn the rule off on a module whose files are lists by design. |
| [`cognitive-complexity`](../src/builtins/code/cognitive-complexity/README.md) | Find the separate ideas in the function and give each a name. | Turn the rule off on a module of generated code. |
| [`dead-config`](../src/builtins/config/dead-config/README.md) | Delete a module nothing imports, or import it where it is needed. | Remove the declaration. On a module nothing imports, write `public: true` if it is used from outside the project, or `exposes: []` if nothing is meant to import it. |

## Make an exception as narrow as its true reason

An exception to a rule goes where its reason is true, and no wider: a wider one hides findings the reason doesn't
cover. From narrowest to widest:

1. **Fix the code.** No exception at all, and the answer for most findings.
2. **Ignore one shared module.** `strings` is imported by every UI component on purpose, so the components' rule
   ignores `strings` alone, and still counts every other module:

   ```yaml fragment
   component:
     ruleset: { rules: { module-dependencies: { ignore: [strings] } } }
   ```

3. **Turn a rule off for a role.** A composition root imports every area because wiring them is its job, so
   `module-dependencies` is off on that module alone:

   ```yaml fragment
   main: { files: src/main.ts, ruleset: { rules: { module-dependencies: off } } }
   ```

   Rulesets bundle the settings for common roles: `warp:wiring` for a composition root, `warp:toolkit` for shared
   helpers, `warp:test` for tests. [config.md](config.md#rulesets) lists what each turns off.

4. **Change a threshold at the root.** A project that judges every module by a different `max` sets it once, at the
   root, for all of them.

### Judge an exception by what it hides later

An exception clears today's findings, and it also stops warp from reporting the ones that come after. Judge it by
those. A rule turned off, or a raised `max`, reports nothing new on that module: a fifth consumer next month goes
unseen, and so does a surface that grows past the old limit. An `ignore` that names the one module known to be fine
still reports the next module that isn't.

When the reason for an exception is what a module is, put the exception where every module of that kind gets it: on
the archetype, or on the parent that holds them all. A domain whose entities every layer reads by design takes the
exception on `domain`, so each new domain module gets it with the same reason:

```yaml fragment
domain:
  dir: src/domain
  ruleset: { rules: { export-consumers: off } }
  modules:
    orders: { dir: orders }
    customers: { dir: customers }
```

Before an exception removes a signal, name what still catches a regression there. With narrow `dependencies`, a new
module that reaches into `domain` still has to be granted it, and [`repeated-derivation`](../src/builtins/code/repeated-derivation/README.md)
still reports readers that each rebuild the same fact from it. If nothing still catches the regression, the exception
hides it.

### Bring the choice with its evidence

An exception, a split or a new boundary is a design decision. When it is someone else's to make, bring them what
decides it: each consumer checked, with its file and line; the options, including restructuring the code and
correcting the config, with what each costs; and the one you recommend. A fix can cost coupling elsewhere, such as a
new import from one module into another, and that cost belongs beside it.

## Work through existing findings one at a time

On an existing codebase, `warp check` reports findings that were there before the config. Each is the same choice:
change the config, or fix the code. `warp diff` reports only what a change makes new or worse, so they can be settled
one at a time while new work stays checked.
