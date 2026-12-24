# complex-function

Report a function whose cognitive complexity is over its limit.

A reader has to hold every branch, loop and break in flow in their head, and nesting multiplies it. Past a point, people
change the function without understanding all of it. Cognitive complexity counts that cost, so a nested `if` costs more
than a flat `switch`.

## Example

With `rules: { complex-function: { max: 4 } }` in a ruleset.

Incorrect code, a total of 10:

```ts fragment
export function grade(score: number, strict: boolean) {
  if (score > 90) {                  // +1
    for (const n of [1, 2]) {        // +2 (nesting 1)
      if (strict && n > 1) return 'A+'; // +3 (nesting 2), +1 for &&
    }
    return 'A';
  } else if (score > 50 || strict) { // +1, +1 for ||
    return 'B';
  } else {                           // +1
    return 'C';
  }
}
```

```text
src/grade.ts:1 [complex-function] Function grade in src/grade.ts:1 has cognitive complexity 10 (limit 4). Find the separate ideas it holds and give each a function named for what it decides. Moving code out only to lower the score hides the problem.
```

Correct code: the grade within the top band is an idea of its own, so it gets a name. `grade` totals 3 and `topGrade` 1.

```ts fragment
const topGrade = (strict: boolean) => (strict ? 'A+' : 'A');

export function grade(score: number, strict: boolean) {
  if (score > 90) return topGrade(strict);
  if (score > 50 || strict) return 'B';
  return 'C';
}
```

## How to fix

Find the separate ideas the function holds, such as a rule, a lookup, or one case's handling, and give each a function
named for what it decides. Then return early, or replace branches with a lookup.

Moving a block out only to lower the score splits one idea across two places, which is harder to follow.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

The score is SonarSource's cognitive complexity, for each outermost function with its nested functions counted in:

- `if`, ternaries, `switch`, loops and `catch` add 1 plus their nesting depth.
- `else`, `else if`, labelled jumps, each run of mixed `&&`/`||`/`??`, and direct recursion add 1. Recursion is a call
  that resolves to the function itself, `this.method()` included.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `max` | `15` | The highest total a function may have. |

## When not to use it

For generated code, or parsers and state machines whose shape follows a grammar. Turn the rule off for that module.
