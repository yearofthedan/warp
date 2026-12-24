Rule: a name a module's entry exports is reported when no other module imports it.

```yaml warp.yaml
project:
  ruleset: { rules: { unneeded-exposure: on } }
  modules:
    app:
      dir: src
      exposes: []
      modules:
        billing: { dir: billing, entry: index.ts }
        ui: { dir: ui, dependencies: [billing], exposes: [] }
```

```ts src/billing/refund.ts
export const refund = (id: string) => `refund ${id}`;
export const reissue = (id: string) => `reissue ${id}`;
```

```ts src/billing/index.ts
export { refund, reissue } from './refund.ts';
```

```ts src/billing/audit.ts
import { reissue } from './refund.ts';
export const audit = (id: string) => reissue(id);
```

```ts src/ui/page.ts
import { refund } from '../billing/index.ts';
export const page = (id: string) => refund(id);
```

```sh
warp check
```

```text stdout
src/billing/index.ts:1 [unneeded-exposure] src/billing/index.ts exports reissue on src/billing's surface, but nothing outside src/billing imports it. Stop exporting it from src/billing/index.ts, or keep the file off the surface.

By rule and module:
  unneeded-exposure  src/billing  1

Rule docs:
- unneeded-exposure: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/unneeded-exposure/README.md

1 finding
```
