# unresolved-import

Report each relative import that resolves to no file.

The other import rules judge an import by the file it reaches, so without this one a typo in a path would pass.

## Example

```yaml
project:
  modules:
    ui: { dir: src/ui }
  ruleset: [warp:boundaries]
```

Incorrect code, with no `src/ui/crad.ts` in the project:

```ts fragment
// src/ui/card.test.ts
import { card } from './crad.ts';
```

```text
src/ui/card.test.ts:1 [unresolved-import] ./crad.ts from src/ui/card.test.ts resolves to no file. Fix the path, or add the file it names.
```

Correct code:

```ts fragment
// src/ui/card.test.ts
import { card } from './card.ts';
```

## How to fix

Fix the path, or add the file it names.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

- An import is judged when its specifier starts with `.` or `/`.
  [`package-outside-reach`](../../config/package-outside-reach/README.md) covers packages.
- It passes when TypeScript resolves it, or when a file sits at the path it names, such as a stylesheet:
  `import './card.css'`.

## When not to use it

When a build step generates the files these imports name, and warp runs before it. Turn the rule off for the modules
that import them.
