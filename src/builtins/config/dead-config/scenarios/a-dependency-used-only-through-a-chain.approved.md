Rule: adding the dependency that chain-outside-reach asks for passes dead-config too, though no file imports from it.

```yaml warp.yaml
project:
  ruleset: { rules: { chain-outside-reach: on, dead-config: on } }
  modules:
    files: { dir: src/files }
    workspace: { dir: src/workspace, dependencies: [files] }
    moves: { dir: src/moves, public: true, dependencies: [workspace, files] }
```

```ts src/files/disk.ts
export interface Disk {
  rename(from: string, to: string): void;
}
```

```ts src/workspace/scope.ts
import type { Disk } from '../files/disk.ts';

export interface Scope {
  readonly disk: Disk;
}
```

```ts src/moves/move.ts
import type { Scope } from '../workspace/scope.ts';

export const move = (scope: Scope, from: string, to: string): void => scope.disk.rename(from, to);
```

```sh
warp check
```

```text stdout
No findings.
```
