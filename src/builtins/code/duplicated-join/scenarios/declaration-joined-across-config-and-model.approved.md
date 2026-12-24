Rule: a join of fields from two modules is reported when two other modules make it, and the module that already imports the other is named to offer it.

```yaml warp.yaml
project:
  ruleset: { rules: { duplicated-join: on } }
  modules:
    config: { dir: src/config }
    model: { dir: src/model, dependencies: [config] }
    fixes: { dir: src/fixes, dependencies: [config, model] }
    rules: { dir: src/rules, dependencies: [config, model] }
```

```ts src/config/data.ts
export interface ModuleData {
  name: string;
  exposes: string[];
}
```

```ts src/model/view.ts
import type { ModuleData } from '../config/data.ts';

export interface ModuleView {
  name: string;
  declared: ModuleData[];
}
```

```ts src/fixes/fixes.ts
import type { ModuleData } from '../config/data.ts';
import type { ModuleView } from '../model/view.ts';

export const declarationOf = (modules: ModuleData[], view: ModuleView): ModuleData | undefined =>
  modules.find((data) => data.name === view.name);
```

```ts src/rules/unused.ts
import type { ModuleData } from '../config/data.ts';
import type { ModuleView } from '../model/view.ts';

export const exposed = (modules: ModuleData[], view: ModuleView): string[] =>
  modules.find((data) => view.name === data.name)?.exposes ?? [];
```

```sh
warp check
```

```text stdout
src/fixes/fixes.ts:5 [duplicated-join] 2 modules each match ModuleData.name against ModuleView.name: src/fixes and src/rules. They each do the same coordination of src/config's and src/model's data by hand, so each must change when it does, and the copies can drift apart. src/model, which already depends on src/config, should offer it, as a function or a field that holds the answer, for each to call.
  src/fixes: src/fixes/fixes.ts:5
  src/rules: src/rules/unused.ts:5

By rule and module:
  duplicated-join  src/fixes  1

Rule docs:
- duplicated-join: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/code/duplicated-join/README.md

1 finding
```
