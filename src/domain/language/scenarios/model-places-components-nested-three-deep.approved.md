Rule: in components nested at any depth, the most specific pattern claims each file, test patterns included.

```yaml warp.yaml
root:
  modules:
    ui:
      dir: src/ui
      exposes: [components]
      modules:
        components: { dir: '*', archetype: component }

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

```sh
warp model
```

```text stdout
(root)  root: root
  src/ui  ui: root.ui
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

13 modules, 5 files, 3 test files, 0 loose.
```
