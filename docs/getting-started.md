# Getting started

**Audience:** someone adding warp to a TypeScript project for the first time, person or agent.
**Purpose:** a walk through a small project, from install to a config that states its design, a clean `warp check` and a
first `warp diff`.

The walk uses this project:

```text
src/
├── api/
│   ├── orders.ts       takes an order and saves it
│   └── orders.test.ts
├── db/client.ts        reads and writes the database
├── lib/format.ts       formats amounts
├── utils/slug.ts       turns a title into a slug
└── index.ts            starts the app
```

## 1. Install

warp needs Node 26 or later.

```sh
pnpm add -D @yearofthedan/warp
```

## 2. Say how the project should fit together

Write down the parts the project is meant to have, and what each may use. Go by the design you want rather than the
imports in the code: step 4 shows where the two differ. For this project:

- `utils`, `lib` and `db` each do one job, and use nothing else in the project.
- `api` uses all three, and zod to check its input.
- `main` starts the app, so it uses `api`.
- Each module's tests may use what that module uses, and vitest.

Put that in `warp.yaml`, next to the project's `tsconfig.json`:

```yaml
project:
  ruleset: [warp:boundaries, warp:cohesion, warp:coupling]
  modules:
    utils: { dir: src/utils }
    lib: { dir: src/lib }
    db: { dir: src/db }
    api: { dir: src/api, dependencies: [db, lib, utils, npm:zod] }
    main: { files: src/index.ts, dependencies: [api], public: true }
  test:
    ruleset: [warp:test]
    modules:
      tests: { inherited: true, files: '**/*.test.ts', of: [self], dependencies: [npm:vitest] }
```

- `project` describes the whole codebase, and each key under its `modules` is a [module](concepts.md#module): a folder,
  with `dir`, or some files, with `files`.
- `dependencies` is all a module may import from outside itself: other modules, and packages as `npm:` entries.
- `public: true` marks a module [used from outside the project](concepts.md#public-module), here the file that starts
  the app.
- `ruleset` turns on warp's three [classes of rules](config.md#rulesets).
- The `test` block covers the test files. `inherited: true` gives each folder module its own copy of the `tests` line.
  In a copy, `self` is the module that has it, so `of: [self]` lets the tests in `src/api` import what `api` holds and
  what `api` may import. `warp:test` turns off the rules that misfire on test code.

If your tsconfig has another name, add `tsconfig: [tsconfig.app.json]` beside `project`. Where many folders play the
same part, such as one per feature, [one line covers them
all](good-config.md#state-the-rule-for-a-kind-and-name-only-the-exceptions).

## 3. See how warp reads it

```sh
pnpm exec warp model
```

```text
project
  src/utils  utils: project.utils, 1 file
  src/lib  lib: project.lib, 1 file
  src/db  db: project.db, 1 file
  src/api  api: project.api, 1 file
    src/api:tests  1 test file, from project.tests
  (project):main  1 file, public

6 modules, 5 files, 1 test file, 0 loose.
```

Each line under `project` is a module and its files. A [loose](concepts.md#loose-file) file is one that no module holds.
If you have some, decide which part of the design each belongs to, and have that part's module hold it.

## 4. See where the code disagrees

```sh
pnpm exec warp check
```

```text
src/utils/slug.ts:1 [import-outside-reach] src/utils/slug.ts (project.utils src/utils) imports src/db/client.ts (project.db src/db), which is outside utils's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add db to project.utils.dependencies (warp.yaml:4).

By rule and module:
  import-outside-reach  src/utils  1

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

1 finding
```

Each [finding](concepts.md#finding) is a file and line, the rule in brackets, what is wrong, and how to fix it. This one
says `slug.ts` reads the database, which the design keeps out of `utils`.

## 5. Choose which one is wrong

Either the code or the config is wrong, and you decide which. If the design is still what you want, change the code. If
the import is how the project should work, change the config, here by adding `db` to the `dependencies` of `utils`.

In this project the code is wrong. `slug.ts` asks the database whether a slug is taken:

```ts fragment
import { slugExists } from '../db/client.ts';

export const uniqueSlug = (title: string): string => {
  const slug = slugify(title);
  return slugExists(slug) ? `${slug}-2` : slug;
};
```

It can take that question as a parameter instead, and `api`, which may use `db`, passes `slugExists` in:

```ts fragment
export const uniqueSlug = (title: string, exists: (slug: string) => boolean): string => {
  const slug = slugify(title);
  return exists(slug) ? `${slug}-2` : slug;
};
```

`warp check` then reports no findings. [Fixing findings](fixing-findings.md) helps with harder choices.

## 6. Check each edit

`warp diff HEAD` reports only what the working tree made new or worse since the last commit. Here an edit made
`src/lib/format.ts` import from `db`:

```sh
pnpm exec warp diff HEAD
```

```text
new: src/lib/format.ts:1 [import-outside-reach] src/lib/format.ts (project.lib src/lib) imports src/db/client.ts (project.db src/db), which is outside lib's reach. Move the code that needs it into a module that may import it, or pass the dependency in. If the dependency is intended, add db to project.lib.dependencies (warp.yaml:5).

Rule docs:
- import-outside-reach: https://github.com/yearofthedan/warp/blob/warp-v<version>/src/builtins/config/import-outside-reach/README.md

1 new finding, 0 worsened, 0 resolved.
```

An existing project may start with many findings. Commit the config with them still there: `warp diff` leaves them out
unless an edit makes one worse, so you can work through them one at a time.

## Read next

- [Agents and CI](agents-and-ci.md): run `warp diff` after each agent edit, and `warp check` on pull requests.
- [What a good warp.yaml looks like](good-config.md): what belongs in the config as the project grows.
- [Config](config.md): every option.
