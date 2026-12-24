# overexposed-method

Report a public method that only its own class calls.

It looks like something other code depends on, so changing it seems riskier than it is.

## Example

```yaml
project:
  ruleset: [warp:exposure]
  modules:
    orders: { dir: src/orders }
    app: { files: src/main.ts, dependencies: [orders], public: true }
```

Incorrect code, where `main.ts` calls only `total`:

```ts fragment
// src/orders/order.ts
export class Order {
  constructor(private readonly prices: number[]) {}
  total() {
    return this.sum() * 1.2;
  }
  sum() {
    return this.prices.reduce((sum, price) => sum + price, 0);
  }
}
```

```text
src/orders/order.ts:6 [overexposed-method] Order.sum in src/orders/order.ts is public, but only Order itself calls it. Make it private.
```

Correct code:

```ts fragment
// src/orders/order.ts
export class Order {
  constructor(private readonly prices: number[]) {}
  total() {
    return this.sum() * 1.2;
  }
  private sum() {
    return this.prices.reduce((sum, price) => sum + price, 0);
  }
}
```

## How to fix

| The method | Fix |
| --- | --- |
| No subclass overrides it | Make it `private`. TypeScript's `noUnusedLocals` then reports it when the class stops calling it. |
| A subclass overrides it | Make it `protected`, so the subclass can still override it. |

When an interface or base class in the project declares the method, take it off that type too. If a library calls the
method by name without a type that declares it, add the name to `ignore`. If a framework calls it because of a decorator,
add the decorator to `ignoreDecorators`.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

- A method that nothing calls, or that only tests call, is dead: [`dead-method`](../dead-method/README.md) reports it.
- A method that tests call isn't reported, since the tests need it.
- A call from a subclass, such as `super.read()`, counts as a call from outside the class, so the method isn't reported.
- What counts as a call, and which classes and methods are judged, are the same as for
  [`dead-method`](../dead-method/README.md#what-counts).

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `ignore` | `[]` | Names of methods that something outside the project calls, such as `toJSON`. |
| `ignoreDecorators` | `[]` | Decorators that make a framework call the method, such as `npm:@nestjs/common#Get`. |

[`dead-method`](../dead-method/README.md#ignoredecorators) says how to write `ignoreDecorators`.

## When not to use it

Turn the rule off for a module of generated classes.
