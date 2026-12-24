Rule: findings inside archetypes name the module and the archetype, and advice names every requires and dependency to add on the way.

```yaml warp.yaml
tsconfig: [tsconfig.json, tsconfig.test.json]

project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
  modules:
    domain: { dir: src/domain, archetype: layer, test: { dependencies: [testing] } }
    ui: { dir: src/ui, archetype: ui, dependencies: [domain] }
    main: { files: src/main.ts, dependencies: [domain, ui], exposes: [] }
  test:
    provides: { testing: ['node:*'] }

archetypes:
  layer:
    exposes: [api]
    modules:
      src: { files: '**' }
      api: { files: index.ts, dependencies: [src] }
    test:
      requires: [testing]
      modules:
        tests: { files: '**/*.test.ts', of: [self], dependencies: [testing] }

  component:
    marker: '{name}.dom.ts'
    requires: [strings]
    exposes: [render]
    modules:
      subcomponent: { dir: '*', archetype: component, dependencies: [strings] }
      logic: { files: '*.ts' }
      render: { files: '{name}.dom.ts', dependencies: [logic, subcomponent.render, strings] }

  ui:
    modules:
      strings: { dir: strings }
      components: { dir: '*', archetype: component, dependencies: [strings] }
```

```json tsconfig.json
{
  "compilerOptions": { "target": "es2022", "module": "nodenext", "strict": true, "noEmit": true, "allowImportingTsExtensions": true },
  "include": ["src"],
  "exclude": ["src/**/*.test.ts"]
}
```

```json tsconfig.test.json
{
  "extends": "./tsconfig.json",
  "include": ["src/**/*.test.ts"],
  "exclude": []
}
```

```ts src/domain/index.ts
export { order, type Order } from './order.ts';
```

```ts src/domain/order.test.ts
import { equal } from 'node:assert/strict';
import { order } from './order.ts';

export const checksTotal = (): void => equal(order(1).total, 1);
```

```ts src/domain/order.ts
export interface Order {
  total: number;
}

export const order = (total: number): Order => ({ total });
```

```ts src/main.ts
import { order } from './domain/index.ts';
import { renderCard } from './ui/card/card.dom.ts';

export const main = (): string => `${renderCard()} of ${order(1).total}`;
```

```ts src/stray.ts
export const stray = true;
```

```ts src/ui/card/card.dom.ts
import { cardTotal } from './card.ts';
import { title } from '../strings/en.ts';

export const renderCard = (): string => `${title}: ${cardTotal()}`;
```

```ts src/ui/card/card.ts
import { format } from 'node:util';
import { order } from '../../domain/order.ts';

export const cardTotal = (): string => format('%d', order(2).total);
```

```ts src/ui/strings/en.ts
export const title = 'Total';
```

```sh
warp check --fail
```

```text stdout
src/stray.ts:1 [unclaimed-file] src/stray.ts is in no module of the project, so nothing says what it may import. Add a files module to project that matches it, or move it into a module's folder.
src/ui/card/card.ts:2 [import-outside-reach] src/ui/card/card.ts (logic of component src/ui/card) imports src/domain/order.ts (src of layer src/domain), which src/domain keeps private (it exposes api). Import what src/domain exposes instead, once you add domain to component.requires (warp.yaml:26), bound in the dependencies of component.subcomponent and ui.components, add domain to ui.requires (warp.yaml:33), bound in the dependencies of project.ui and add domain to component.logic.dependencies (warp.yaml:30). Or, if src/domain/order.ts should be public, add src to layer.exposes (warp.yaml:15).
src/ui/card/card.ts:1 [package-outside-reach] src/ui/card/card.ts (logic of component src/ui/card) imports node:util, a package outside logic's reach. Move the code that needs it into a module that may import it. If the dependency is intended, add node:util to component.logic.dependencies (warp.yaml:30).
warp.yaml:20 [requires-too-broad] layer.test.requires names testing, which its uses fill with the group project.test.provides.testing as a whole: node:*. Say what it needs instead: drop the slot, and name node:* in the dependencies of the modules that use them.
src/domain/index.ts:1 [cross-module-reexport] src/domain/index.ts (api of layer src/domain) re-exports order, Order from src/domain/order.ts (src of layer src/domain), so its importers reach src/domain:src through src/domain:api. src/main.ts may not use src/domain:src directly, so give src/domain:api its own type that hides it, or move it into src/domain:api if src/domain:api owns it.
warp.yaml:31 [dead-config] component.render.dependencies names subcomponent.render, but nothing in src/ui/card:render imports through it. Remove it.
warp.yaml:8 [dead-config] project.ui.dependencies names domain, but nothing in src/ui imports through it. Remove it.
warp.yaml:29 [dead-config] component.subcomponent matches no files: dir: '*' finds nothing in src/ui/card. Fix the pattern, or remove the module.

By rule and module:
  dead-config            warp.yaml          3
  cross-module-reexport  src/domain:api     1
  import-outside-reach   src/ui/card:logic  1
  package-outside-reach  src/ui/card:logic  1
  requires-too-broad     warp.yaml          1
  unclaimed-file         (project)          1

Rule docs:
- unclaimed-file: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/unclaimed-file/README.md
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md
- package-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/package-outside-reach/README.md
- requires-too-broad: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/requires-too-broad/README.md
- cross-module-reexport: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/cross-module-reexport/README.md
- dead-config: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/dead-config/README.md

8 findings
```

```text exit
1
```
