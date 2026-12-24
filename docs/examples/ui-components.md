# UI components

**Audience:** anyone writing a config for a UI whose components nest inside each other.
**Purpose:** a worked config that describes every component once, and the finding it gives when a component reaches past
another's front door.

```text
src/
├── ui/
│   ├── strings.ts                  shared copy, for every component
│   ├── icons/cartIcon.ts           shared icons; no icons.dom.ts, so not a component
│   └── cart/
│       ├── cart.dom.ts             cart's render: the file other code imports
│       ├── cart.ts                 cart's logic
│       ├── cart.driver.ts          drives cart in tests
│       ├── cart.test.ts            tests cart through the driver
│       └── badge/
│           ├── badge.dom.ts        badge's render, a component inside cart
│           └── badge.ts            badge's logic
└── main.ts                         the app, which renders the cart
```

Every component has the same shape, so one archetype, `component`, describes it. A folder is a component when it holds
the marker, `{name}.dom.ts`, where `{name}` is the folder's name. Inside a component:

- `logic` holds the plain functions, which reach `strings` and nothing that renders.
- `render` is the component's front door. It reaches its logic, the shared `strings` and `icons`, and the render of each
  component inside it.
- `subcomponent` is the archetype used again, so `cart/badge/` is a component of its own, and nesting goes as deep as
  the folders do.
- `driver` holds what tests use to drive the component, and `tests` reach the driver as well as the component.

The archetype `requires` `strings` and `icons`, and `components` fills both, so a component reaches nothing else outside
itself.

```yaml warp.yaml
project:
  modules:
    ui:
      dir: src/ui
      exposes: [components]
      archetypes:
        component:
          marker: '{name}.dom.ts'
          requires: [strings, icons]
          exposes: [render]
          modules:
            subcomponent:
              dir: '*'
              archetype: component
              dependencies: [strings, icons]
            logic: { files: '*.ts', dependencies: [strings] }
            render: { files: '{name}.dom.ts', dependencies: [logic, subcomponent.render, strings, icons] }
          test:
            modules:
              driver: { files: '*.driver.ts', of: [self] }
              tests: { files: '*.test.ts', of: [self], dependencies: [driver, npm:vitest] }
      modules:
        strings: { files: strings.ts }
        icons: { dir: icons }
        components:
          dir: '*'
          archetype: component
          dependencies: [strings, icons]
    main: { files: src/main.ts, dependencies: [ui], public: true }
  test:
    ruleset: [warp:test]
  ruleset: [warp:boundaries, warp:cohesion, warp:coupling]
```

```ts src/ui/strings.ts
export const strings = { title: 'Your cart', empty: 'Nothing here yet' };
```

```ts src/ui/icons/cartIcon.ts
export const cartIcon = '<svg aria-hidden="true"></svg>';
```

```ts src/ui/cart/cart.ts
import { strings } from '../strings.ts';

export const summary = (prices: number[]): string =>
  prices.length === 0 ? strings.empty : `${prices.length} items, ${prices.reduce((sum, price) => sum + price, 0)}`;
```

```ts src/ui/cart/badge/badge.ts
export const badgeText = (count: number): string => (count > 99 ? '99+' : String(count));
```

```ts src/ui/cart/badge/badge.dom.ts
import { cartIcon } from '../../icons/cartIcon.ts';
import { badgeText } from './badge.ts';

export const renderBadge = (count: number): string => `<span>${cartIcon}${badgeText(count)}</span>`;
```

The cart's render takes the badge's logic directly, instead of going through the badge's render:

```ts src/ui/cart/cart.dom.ts
import { strings } from '../strings.ts';
import { badgeText } from './badge/badge.ts';
import { summary } from './cart.ts';

export const renderCart = (prices: number[]): string =>
  `<h2>${strings.title} ${badgeText(prices.length)}</h2><p>${summary(prices)}</p>`;
```

```ts src/ui/cart/cart.driver.ts
import { renderCart } from './cart.dom.ts';

export const cartText = (prices: number[]): string => renderCart(prices).replace(/<[^>]+>/g, '');
```

```ts src/ui/cart/cart.test.ts
import { expect, it } from 'vitest';
import { cartText } from './cart.driver.ts';

it('says when the cart is empty', () => {
  expect(cartText([])).toContain('Nothing here yet');
});
```

```ts src/main.ts
import { renderCart } from './ui/cart/cart.dom.ts';

export const page = renderCart([3, 4]);
```

`badge` exposes only its render, so `cart.dom.ts` reaching `badge.ts` is a finding. The cart's grant to
`subcomponent.render`, the way in meant for this import, goes unused, and nothing imports the badge's render, so
`dead-config` reports both. The fix is in the code, as [fixing
findings](../fixing-findings.md#read-it-as-a-question-about-the-design) describes: the cart calls `renderBadge`, and the
badge keeps how it counts to itself.

```sh
warp check
```

```text stdout
src/ui/cart/cart.dom.ts:2 [import-outside-reach] src/ui/cart/cart.dom.ts (render of component src/ui/cart) imports src/ui/cart/badge/badge.ts (logic of component src/ui/cart/badge), which src/ui/cart/badge keeps private (it exposes render). Import what src/ui/cart/badge exposes instead. Or, if src/ui/cart/badge/badge.ts should be public, add logic to project.ui.archetypes.component.exposes (warp.yaml:10) (all 2 component modules).
warp.yaml:17 [dead-config] project.ui.archetypes.component.render.dependencies names subcomponent.render, but nothing in src/ui/cart:render, src/ui/cart/badge:render imports through it. Remove it.
warp.yaml:17 [dead-config] project.ui.archetypes.component.render holds src/ui/cart/badge:render, but nothing outside src/ui/cart/badge:render imports it. Remove src/ui/cart/badge:render, or import it where it is needed.

By rule and module:
  dead-config           warp.yaml           2
  import-outside-reach  src/ui/cart:render  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md
- dead-config: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/dead-config/README.md

3 findings
```
