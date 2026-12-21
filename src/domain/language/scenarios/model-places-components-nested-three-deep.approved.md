Rule: a component nested at any depth gives each file to the module with the most specific pattern, test modules included, and a folder without the marker is no component.

```yaml warp.yaml
root:
  modules:
    ui:
      dir: src/ui
      exposes: [components]
      modules:
        icons: { dir: icons, exposes: all }
        components: { dir: '*', archetype: component }
  test:
    modules:
      helpers:
        dir: src/test-helpers
        modules:
          contract: { files: [driver.ts, steps.ts] }

archetypes:
  component:
    marker: '{name}.dom.ts'
    exposes: [dom]
    modules:
      subcomponent: { dir: '*', archetype: component }
      logic: { files: '*.ts', exposes: all }
      dom: { files: '{name}.dom.ts', dependencies: [logic, subcomponent.dom], exposes: all }
    test:
      exposes: [dsl]
      modules:
        dsl: { files: '*.dsl.ts', of: [self] }
        testPage: { files: '*.test-page.ts' }
        tests: { files: '*.test.ts', of: [self], dependencies: [dsl] }
```

```ts src/ui/icons/plus.ts
export const plus = 1;
```

```ts src/ui/project/project.dom.ts
export const projectDom = 1;
```

```ts src/ui/project/graph/graph.dom.ts
export const graphDom = 1;
```

```ts src/ui/project/graph/layout.ts
export const layout = 1;
```

```ts src/ui/project/graph/card/card.ts
export const cardLogic = 1;
```

```ts src/ui/project/graph/card/card.dom.ts
export const cardDom = 1;
```

```ts src/ui/project/graph/card/card.dsl.ts
export const cardDsl = 1;
```

```ts src/ui/project/graph/card/card.test-page.ts
export const cardTestPage = 1;
```

```ts src/ui/project/graph/card/card.test.ts
export const cardTest = 1;
```

```ts src/test-helpers/driver.ts
export const driver = 1;
```

```ts src/test-helpers/page.ts
export const page = 1;
```

```sh
warp model
```

```text stdout
(root)  root: root
  src/ui  ui: root.ui
    src/ui/icons  icons: root.ui.icons, 1 file
    src/ui/project  components: component {name=project}
      src/ui/project/graph  subcomponent: component {name=graph}
        src/ui/project/graph/card  subcomponent: component {name=card}
          src/ui/project/graph/card:logic  1 file
          src/ui/project/graph/card:dom  1 file
          src/ui/project/graph/card:dsl  1 test file
          src/ui/project/graph/card:testPage  1 test file
          src/ui/project/graph/card:tests  1 test file
        src/ui/project/graph:logic  1 file
        src/ui/project/graph:dom  1 file
      src/ui/project:dom  1 file
  src/test-helpers  helpers: root.helpers, 1 test file
    src/test-helpers:contract  1 test file

16 modules, 6 files, 5 test files, 0 loose.
```
