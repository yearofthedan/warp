Rule: a module's declaration looked up by name in two other modules is reported, whichever side of the comparison each field is on, including a field of a union of the owner's types.

```yaml warp.yaml
root:
  ruleset: { rules: { repeated-derivation: on } }
  modules:
    config: { dir: src/config, exposes: all }
    fixes: { dir: src/fixes, dependencies: [config] }
    rules: { dir: src/rules, dependencies: [config] }
```

```ts src/config/data.ts
export interface DirModuleData {
  kind: 'dir';
  name: string;
  archetype: string;
}

export interface FilesModuleData {
  kind: 'files';
  name: string;
  files: string[];
}

export type ModuleData = DirModuleData | FilesModuleData;

export interface ModuleRef {
  module: string;
}
```

```ts src/fixes/fixes.ts
import type { ModuleData, ModuleRef } from '../config/data.ts';

export const declared = (modules: ModuleData[], ref: ModuleRef): ModuleData | undefined =>
  modules.find((data) => data.name === ref.module);
```

```ts src/rules/unused.ts
import type { ModuleData, ModuleRef } from '../config/data.ts';

export const named = (modules: ModuleData[], ref: ModuleRef): boolean =>
  modules.some((data) => ref.module === data.name);
```

```sh
warp check
```

```text stdout
src/fixes/fixes.ts:4 [repeated-derivation] 2 modules each match (DirModuleData | FilesModuleData).name against ModuleRef.module: src/fixes and src/rules. They each do the same coordination of src/config's data by hand, so each must change when it does, and the copies can drift apart. src/config should offer it, as a function or a field that holds the answer, for each to call.

By rule and module:
  repeated-derivation  src/fixes  1

1 finding
```
