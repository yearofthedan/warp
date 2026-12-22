# Getting started

**Audience:** someone adding warp to a TypeScript project for the first time, person or agent.
**Purpose:** a walk from install to a config that states the project's design, a clean `warp check` and a first
`warp diff`, on a small project.

The walk uses this project. Yours will differ in names, and the steps are the same:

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

Write down the parts the project is meant to have, and what each may use. Go by the design you want rather than by the
imports in the code: step 4 shows where the two differ. For this project:

- `utils`, `lib` and `db` each do one job, and use nothing else in the project.
- `api` uses all three, and zod to check its input.
- `main` starts the app, so it uses `api`.
- Tests may use what the project uses, and vitest.

Put that in `warp.yaml`, next to the project's `tsconfig.json`:

```yaml
root:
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
      tests: { files: 'src/**/*.test.ts', of: [self], dependencies: [npm:vitest] }
```

- `root` is the project's folder, and each key under its `modules` is a [module](concepts.md#module). `dir` makes a
  folder a module, and `files` makes one of the files it matches.
- `dependencies` is all a module may import from outside itself: other modules, and packages as `npm:` entries. `utils`
  names none, so it may import only its own files.
- `public: true` says a module is [used from outside the project](concepts.md#public-module), so nothing inside has to
  import it.
- A module offers every file it owns to the modules that name it. To offer fewer, give it
  [`exposes`](concepts.md#exposes-and-surface).
- `ruleset` turns on warp's three [classes of rules](config.md#rulesets) for the whole project. No rule runs without
  one.
- The `test` block makes the test files a [test module](concepts.md#test-module), which production code may not import.
  `of: [self]` lets them reach what the root reaches, and `warp:test` turns off the rules that misfire on test code.
- warp reads the files that `tsconfig.json` includes. If yours has another name, add `tsconfig: [tsconfig.app.json]` at
  the [top level](config.md) of `warp.yaml`, beside `root`.

Each folder here plays a different part, so each has a line. Where many folders play the same part, such as one per
feature, [one declaration covers them all](good-config.md#state-the-rule-for-a-kind-and-name-only-the-exceptions).

## 3. See how warp reads it

```sh
pnpm exec warp model
```

```text
(root)  root: root
  src/utils  utils: root.utils, 1 file
  src/lib  lib: root.lib, 1 file
  src/db  db: root.db, 1 file
  src/api  api: root.api, 1 file
  (root):main  1 file, public
  (root):tests  1 test file

7 modules, 5 files, 1 test file, 0 loose.
```

Each line is a module and its files. A [loose](concepts.md#loose-file) file is one that no module holds. On a larger
project the first config often leaves some. Decide which part of the design each belongs to, then have that part's
module hold it, adding the module if there isn't one.

## 4. See where the code disagrees

```sh
pnpm exec warp check
```

```text
src/utils/slug.ts:1 [import-outside-reach] src/utils/slug.ts (root.utils src/utils) imports src/db/client.ts (root.db src/db), which is outside utils's reach. Add db to root.utils.dependencies (warp.yaml:4), or move the code.

By rule and module:
  import-outside-reach  src/utils  1

1 finding
```

Each [finding](concepts.md#finding) is a file and line, the rule in brackets, what is wrong, and how to fix it. This
one says `slug.ts` reads the database, which the design keeps out of `utils`.

## 5. Choose which one is wrong

A finding means the code or the config is wrong, and you decide which:

- If the design is still what you want, change the code.
- If the import is how the project should work, change the config. For this finding, that would
  mean adding `db` to the `dependencies` of `utils`.

Here the code is wrong. `slug.ts` asks the database whether a slug is taken:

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
new: src/lib/format.ts:1 [import-outside-reach] src/lib/format.ts (root.lib src/lib) imports src/db/client.ts (root.db src/db), which is outside lib's reach. Add db to root.lib.dependencies (warp.yaml:5), or move the code.

1 new finding, 0 worsened, 0 resolved.
```

An existing project may start with many findings. Commit the config with them still there: `warp diff` leaves them out
unless an edit makes one worse, so you can work through them one at a time.

Once none are left, `warp check --fail` in CI keeps it that way: it exits 1 on any finding. [Agents and
CI](agents-and-ci.md) shows how to run `warp diff` after each edit and `warp check` in CI. While old findings remain,
a project on GitHub can use the code scanning setup there, which shows a pull request only the findings it adds.

## Read next

- [What a good warp.yaml looks like](good-config.md): what belongs in the config as the project grows.
- [Hexagonal layout](examples/hexagonal.md): a stricter config, for ports and adapters.
- [Config](config.md): every option.
