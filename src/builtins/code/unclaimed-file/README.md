# unclaimed-file

Report a [loose file](../../../../docs/concepts.md#loose-file), one that no module claims.

Every other rule is set by module, so a file in no module is checked against nothing. With this rule on, each new place
for code is a decision.

## Example

```yaml
project:
  modules:
    domain: { files: 'src/domain/**' }
    ui: { files: 'src/ui/**' }
  ruleset: [warp:boundaries]
```

With `src/stray.ts` in the project:

```text
src/stray.ts:1 [unclaimed-file] src/stray.ts is in no module of the project, so nothing says what it may import. Add a files module to project that matches it, or move it into a module's folder.
```

## How to fix

Add a module that matches the file, or move the file into a module's folder. `warp model` lists every loose file.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

A folder module without modules owns all its files, and a module's entry is its own, so neither is loose.

## When not to use it

While a codebase is being described module by module. Turn the rule off in the ruleset of the module still in progress,
so new folders elsewhere are still reported.
