Rule: a module's ruleset extends a named ruleset and adds its own rules, merged onto what it inherits from the project.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
    rules:
      unrelated-file-parts: { maxLines: 15 }
      unrelated-statements: { maxLines: 6 }
      complex-function: { max: 4 }
  modules:
    domain: { dir: src/domain }
    app:
      dir: src/app
      dependencies: [domain]
      ruleset: { extends: [strict], rules: { unrelated-statements: off } }
    adapters: { dir: src/adapters, dependencies: [domain, app] }

rulesets:
  strict:
    rules: { unrelated-file-parts: { maxLines: 10 }, complex-function: { max: 2 } }
```

```json tsconfig.json
{
  "compilerOptions": { "target": "es2022", "module": "nodenext", "strict": true, "noEmit": true, "allowImportingTsExtensions": true },
  "include": ["src"]
}
```

```ts src/adapters/db/orderRepo.ts
import type { Order } from '../../domain/order.ts';

export interface OrderRow {
  id: string;
}

export const saveOrder = (order: Order): OrderRow => ({ id: order.id });
```

```ts src/adapters/index.ts
export * from './db/orderRepo.ts';
```

```ts src/app/handle.ts
import { place, type Order } from '../domain/order.ts';

export function handle(order: Order, log: (line: string) => void) {
  const placed = place(order);
  const id = placed.id;
  log(`placed ${id}`);
  const started = Date.now();
  const elapsed = Date.now() - started;
  console.log(elapsed);
}

export function grade(score: number, strict: boolean) {
  if (score > 90) {
    for (const n of [1, 2]) {
      if (strict && n > 1) return 'A+';
    }
    return 'A';
  } else if (score > 50 || strict) {
    return 'B';
  } else {
    return 'C';
  }
}
```

```ts src/app/index.ts
export { handle } from './handle.ts';
export { type Order } from '../domain/order.ts';
```

```ts src/domain/order.ts
import { saveOrder } from '../adapters/index.ts';
import type { OrderRow } from '../adapters/index.ts';

export interface Order {
  id: string;
}

export const place = (order: Order): OrderRow => saveOrder(order);
```

```ts src/domain/pricing.ts
import { type OrderRow } from '../adapters/db/orderRepo.ts';

const rate = 0.2;

export const tax = (amount: number) => amount * rate;

export const gross = (amount: number) => amount + tax(amount);

export function label(row: OrderRow) {
  return `order ${row.id}`;
}

export function shout(text: string) {
  return text.toUpperCase();
}

export const banner = (text: string) => shout(`** ${text} **`);
```

```ts src/stray.ts
export const stray = 1;
```

```sh
warp check
```

```text stdout
src/stray.ts:1 [unclaimed-file] src/stray.ts is in no module of the project, so nothing says what it may import. Add a files module to project that matches it, or move it into a module's folder.
src/domain/order.ts:1 [import-outside-reach] src/domain/order.ts (project.domain src/domain) imports src/adapters/index.ts (project.adapters src/adapters), which is outside domain's reach. No declared path allows this: either the import or the structure is wrong.
src/domain/pricing.ts:1 [import-outside-reach] src/domain/pricing.ts (project.domain src/domain) imports types from src/adapters/db/orderRepo.ts (project.adapters src/adapters), which is outside domain's reach. No declared path allows this: either the import or the structure is wrong.
src/app/index.ts:2 [cross-module-reexport] src/app/index.ts (project.app src/app) re-exports Order from src/domain/order.ts (project.domain src/domain), so its importers reach src/domain through src/app. Have importers that need it use src/domain directly, give src/app its own type that hides it, or move it into src/app if src/app owns it.
src/adapters/db/orderRepo.ts:1 [file-cycle] src/adapters/db/orderRepo.ts, src/adapters/index.ts and src/domain/order.ts import each other in a loop: src/adapters/db/orderRepo.ts:1 imports src/domain/order.ts, src/adapters/index.ts:1 imports src/adapters/db/orderRepo.ts, src/domain/order.ts:1 imports src/adapters/index.ts. Break it at one of these imports: move what both need into a file they both import, or invert one import.
src/adapters/db/orderRepo.ts:1 [module-cycle] src/adapters and src/domain import each other in a loop: src/adapters -> src/domain (src/adapters/db/orderRepo.ts:1 imports src/domain/order.ts), src/domain -> src/adapters (src/domain/order.ts:1 imports src/adapters/index.ts, and 1 other import). Break it at one of these imports: move what both sides need into a module they both use, or have the inner module own an interface that the outer one implements.
warp.yaml:14 [dead-config] project.adapters.dependencies names app, but nothing in src/adapters imports through it. Remove it.
warp.yaml:10 [dead-config] project.app is open, but nothing outside src/app imports it. Remove the module, write public: true on it if something outside the project uses it, or write exposes: [] if nothing is meant to import it.
src/app/handle.ts:12 [complex-function] Function grade in src/app/handle.ts:12 has cognitive complexity 10 (limit 2). Find the separate ideas it holds and give each a function named for what it decides. Moving code out only to lower the score hides the problem.
src/app/handle.ts:1 [unrelated-file-parts] src/app/handle.ts is 23 lines (tripwire 10) and its top-level code falls into 2 groups that share no calls, top-level state or types: [handle] (lines 3-10); [grade] (lines 12-23). Each group can move to its own file.
src/domain/pricing.ts:1 [unrelated-file-parts] src/domain/pricing.ts is 17 lines (tripwire 15) and its top-level code falls into 3 groups that share no calls, top-level state or types: [rate, tax, gross] (lines 3-7); [label] (lines 9-11); [shout, banner] (lines 13-17). Each group can move to its own file.

By rule and module:
  dead-config            warp.yaml     2
  import-outside-reach   src/domain    2
  complex-function       src/app       1
  cross-module-reexport  src/app       1
  file-cycle             src/adapters  1
  module-cycle           src/adapters  1
  unclaimed-file         (project)     1
  unrelated-file-parts   src/app       1
  unrelated-file-parts   src/domain    1

Rule docs:
- unclaimed-file: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/unclaimed-file/README.md
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md
- cross-module-reexport: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/cross-module-reexport/README.md
- file-cycle: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/file-cycle/README.md
- module-cycle: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/module-cycle/README.md
- dead-config: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/dead-config/README.md
- complex-function: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/complex-function/README.md
- unrelated-file-parts: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/unrelated-file-parts/README.md

11 findings
```
