# Fixing findings

**Audience:** anyone, person or agent, with a warp finding to fix.
**Purpose:** how to read a finding as a question about the design, and how to choose between fixing the code, changing
the config and making an exception.

## Read the finding

```text
src/utils/slug.ts:1 [import-outside-reach] src/utils/slug.ts (project.utils src/utils) imports src/db/client.ts (project.db src/db), which is outside utils's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add db to project.utils.dependencies (warp.yaml:4).
```

| Part | Here | Means |
| --- | --- | --- |
| Location | `src/utils/slug.ts:1` | The file and line to change, for a code fix. |
| Rule | `[import-outside-reach]` | The rule that reports it. Its page is in [the rules table](rules.md). |
| Each file's module | `(project.utils src/utils)` | The module's path from its archetype or the project, then its folder. |
| Why | `outside utils's reach` | Why the config refuses the import. |
| Fixes | `Move the code that needs it … add db to project.utils.dependencies (warp.yaml:4).` | The code fix, then the config change that would let the import through. When no config change would, the message says so. |

A finding about who uses or imports what, from `overshared-export`, `scattered-use`, `too-many-dependencies` or
`duplicated-join`, lists the uses below it by module, each with its file and line. Before the total, the run links the
page of each rule that reported something.

`diff` puts `new:` or `worse (was N):` in front of the finding's line.

## Read it as a question about the design

A finding says the code and the config disagree, and asks why. Answer it from the uses: list each consumer of what the
finding names, with its file and line, and question each one. These questions find most problems:

- **Is the consumer rebuilding something another module should hand it?** Two modules that compute the same thing from a
  third module's data are doing that module's work.
- **Do a module's tests depend on more than the module may?** A core module that declares a port tests against a fake of
  that port, kept beside it. Tests against the real adapter belong in the adapter's module.
- **Does `warp.yaml` match the code?** A missing boundary counts unrelated code as one module. A boundary that isn't
  real splits one idea across two modules, and every use between them shows up as a finding.

Fix what the answers find, then ask the questions again of what remains: each fix can uncover the next problem.

For example, `overshared-export` flags a member of the `Order` class:

```text
src/orders/order.ts:3 [overshared-export] Order#items, exported by src/orders, is used across 4 boundaries: src/billing, src/invoices, src/reports and src/shipping. Its limit here is 3. Give its consumers one way in, such as a function that does the work they repeat with it.
  src/billing: src/billing/charge.ts:8
  src/invoices: src/invoices/render.ts:21
  src/reports: src/reports/orderHistory.ts:5
  src/shipping: src/shipping/parcel.ts:12
```

Its four consumers don't all need the same thing:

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

When a finding is about one import, such as `import-outside-reach`, the same choice is smaller:

- **The code is wrong** when the import breaks the design, such as the domain reaching a database client. Move the code
  that needs the dependency into a module that may have it, or pass the dependency in. In the finding at the top of this
  page, `slug.ts` takes the value it needs as a parameter, and `api` passes it in.
- **The config is wrong** when the design has changed. Change the config in the same commit as the code, so the reviewer
  sees both.

Each rule's page, linked from [the rules table](rules.md), says how to fix its findings.

## Make an exception as narrow as its true reason

An exception wider than its reason hides findings the reason doesn't cover. From narrowest to widest:

1. **Fix the code.** This is the answer for most findings.
2. **Ignore one shared module.** `strings` is imported by every UI component on purpose, so the components' rule ignores
   `strings` alone, and still counts every other module:

   ```yaml fragment
   component:
     ruleset: { rules: { too-many-dependencies: { ignore: [strings] } } }
   ```

3. **Turn a rule off for a role.** A composition root imports every area because wiring them is its job, so
   `too-many-dependencies` is off on that module alone:

   ```yaml fragment
   main: { files: src/main.ts, ruleset: { rules: { too-many-dependencies: off } } }
   ```

   Rulesets bundle the settings for common roles: `warp:wiring` for a composition root, `warp:toolkit` for shared
   helpers, `warp:test` for tests. [config.md](config.md#rulesets) lists what each turns off.

4. **Change a threshold on the project,** when every module should be judged by a different `max`.

### Judge an exception by what it hides later

An exception clears today's findings, and also hides the ones that come after. With a rule turned off, or a `max` raised
well above today's count, a fifth consumer next month goes unseen. A `max` raised only to today's count reports it, and
an `ignore` that names the one module known to be fine still reports the next module that isn't.

When the reason holds for a kind of module, put the exception on the archetype, or on the parent that holds every module
of that kind. A domain whose entities every layer reads by design takes the exception on `domain`, so each new domain
module gets it too:

```yaml fragment
domain:
  dir: src/domain
  ruleset: { rules: { overshared-export: off } }
  modules:
    orders: { dir: orders }
    customers: { dir: customers }
```

Before an exception removes a signal, name what still catches a regression there. With narrow `dependencies`, a new
module that reaches into `domain` still has to be granted it, and
[`duplicated-join`](../src/builtins/code/duplicated-join/README.md) still reports readers that each rebuild the
same fact from it.

### Bring the choice with its evidence

An exception, a split or a new boundary is a design decision. When it is someone else's to make, bring them what decides
it: each consumer checked, with its file and line; the options, with what each costs, such as a new import from one
module into another; and the one you recommend.
