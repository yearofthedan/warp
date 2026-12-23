Rule: a name doesn't count when the one file that uses it only puts it in an object, or calls it as the whole body of a function with arguments passed straight through.

```yaml warp.yaml
project:
  ruleset: { rules: { over-familiar-file: on } }
  modules:
    src: { dir: src, public: true }
```

```ts src/workers.ts
export const list = (setup: string): string[] => [setup];
export const sessions = (setup: string, id: string): string => setup + id;
export const transcript = (setup: string, id: string): string => id + setup;
export const age = (setup: string): number => setup.length;
```

```ts src/harness.ts
import { age, list, sessions, transcript } from './workers.ts';

export const harness = (setup: string) => ({
  list: () => list(setup),
  sessions: (id: string) => sessions(setup, id),
  transcript(id: string) {
    return transcript(setup, id);
  },
  age,
});
```

```sh
warp check
```

```text stdout
No findings.
```
