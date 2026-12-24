Rule: a component's DSL reaches the DSL its nested component exposes to tests, and test code outside reaches the outer DSL alone, since the outer component does not pass the inner one up.

```yaml warp.yaml
project:
  ruleset: { rules: { import-outside-reach: on } }
  modules:
    components: { dir: 'src/ui/*', archetype: component }
  test:
    modules:
      e2e: { dir: src/e2e, dependencies: [components] }

archetypes:
  component:
    marker: '{name}.dom.ts'
    exposes: [dom]
    modules:
      subcomponent: { dir: '*', archetype: component }
      logic: { files: '*.ts' }
      dom: { files: '{name}.dom.ts', dependencies: [logic, subcomponent.dom] }
    test:
      exposes: [dsl]
      modules:
        dsl: { files: '*.dsl.ts', of: [self], dependencies: [subcomponent.dsl] }
        tests: { files: '*.test.ts', of: [self], dependencies: [dsl] }
```

```ts src/ui/project/project.dom.ts
import { renderGraph } from './graph/graph.dom.ts';

export const renderProject = (): string => renderGraph();
```

```ts src/ui/project/project.dsl.ts
import { renderProject } from './project.dom.ts';
import { seesGraph } from './graph/graph.dsl.ts';

export const seesProject = (): boolean => seesGraph() && renderProject() !== '';
```

```ts src/ui/project/graph/graph.dom.ts
export const renderGraph = (): string => 'graph';
```

```ts src/ui/project/graph/graph.dsl.ts
import { renderGraph } from './graph.dom.ts';

export const seesGraph = (): boolean => renderGraph() === 'graph';
```

```ts src/e2e/journey.test.ts
import { seesProject } from '../ui/project/project.dsl.ts';
import { seesGraph } from '../ui/project/graph/graph.dsl.ts';

export const journey = seesProject() && seesGraph();
```

```sh
warp check
```

```text stdout
src/e2e/journey.test.ts:2 [import-outside-reach] src/e2e/journey.test.ts (project.e2e src/e2e) imports src/ui/project/graph/graph.dsl.ts (test module dsl of component src/ui/project/graph), which src/ui/project keeps for its own tests. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add subcomponent to component.test.exposes (warp.yaml:18) (all 2 component modules).

By rule and module:
  import-outside-reach  src/e2e  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

1 finding
```
