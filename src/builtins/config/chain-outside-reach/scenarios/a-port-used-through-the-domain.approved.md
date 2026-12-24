Rule: a file that uses a module outside its reach through a value another module hands it is reported, whether it uses the value in place or destructures it; calling what the middle module offers passes.

```yaml warp.yaml
project:
  ruleset: { rules: { chain-outside-reach: on } }
  modules:
    files: { dir: src/files }
    workspace: { dir: src/workspace, dependencies: [files] }
    moves: { dir: src/moves, dependencies: [workspace] }
```

```ts src/files/disk.ts
export interface Disk {
  exists(path: string): boolean;
  rename(from: string, to: string): void;
}
```

```ts src/workspace/scope.ts
import type { Disk } from '../files/disk.ts';

export class Scope {
  readonly disk: Disk;

  constructor(disk: Disk) {
    this.disk = disk;
  }

  move(from: string, to: string): void {
    if (this.disk.exists(from)) this.disk.rename(from, to);
  }
}
```

```ts src/moves/direct.ts
import type { Scope } from '../workspace/scope.ts';

export const move = (scope: Scope, from: string, to: string): void => {
  const { disk } = scope;
  if (disk.exists(from)) scope.disk.rename(from, to);
};
```

```ts src/moves/parameter.ts
import type { Scope } from '../workspace/scope.ts';

export const move = ({ disk }: Scope, from: string, to: string): void => disk.rename(from, to);
```

```ts src/moves/asked.ts
import type { Scope } from '../workspace/scope.ts';

export const move = (scope: Scope, from: string, to: string): void => scope.move(from, to);
```

```sh
warp check
```

```text stdout
src/moves/direct.ts:5 [chain-outside-reach] src/moves/direct.ts (project.moves src/moves) uses, through Scope.disk, Disk.exists and Disk.rename of src/files/disk.ts (project.files src/files), which is outside moves's reach. Have src/workspace offer what moves needs, or add files to project.moves.dependencies (warp.yaml:6).
src/moves/parameter.ts:3 [chain-outside-reach] src/moves/parameter.ts (project.moves src/moves) uses, through Scope.disk, Disk.rename of src/files/disk.ts (project.files src/files), which is outside moves's reach. Have src/workspace offer what moves needs, or add files to project.moves.dependencies (warp.yaml:6).

By rule and module:
  chain-outside-reach  src/moves  2

Rule docs:
- chain-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/chain-outside-reach/README.md

2 findings
```
