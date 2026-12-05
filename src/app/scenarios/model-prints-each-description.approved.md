Rule: model prints each module's description under it, and each archetype's description once, after the modules.

```yaml warp.yaml
root:
  description: An order app
  modules:
    domain: { dir: src/domain, description: The model of an order, exposes: all }
    ui:
      description: |
        The pages a customer sees.
        Each folder is one view.
      dir: src/ui
      modules:
        views: { dir: '*', archetype: view }
archetypes:
  view:
    description: A page and the logic behind it
    marker: '{name}.view.ts'
```

```ts src/domain/order.ts
export const order = 1;
```

```ts src/ui/basket/basket.view.ts
export const basket = 1;
```

```sh
warp model
```

```text stdout
(root)  root: root
  An order app
  src/domain  domain: root.domain, 1 file
    The model of an order
  src/ui  ui: root.ui
    The pages a customer sees.
    Each folder is one view.
    src/ui/basket  views: view {name=basket}, 1 file

Archetypes:
  view
    A page and the logic behind it

4 modules, 2 files, 0 loose.
```
