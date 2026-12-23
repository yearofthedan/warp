# dead-method

Report a public method that nothing calls, that only its own class calls, or that only tests call.

A method left behind by an edit is still read, tested and kept working by everyone who changes the class. One that was
meant to be called and isn't can be a bug, such as a permission check that never runs. A public method that only its own
class calls looks like something other code depends on, so changing it seems riskier than it is.

## Example

```yaml
project:
  ruleset: [warp:dead-code]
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
  cancel() {}
}
```

```text
src/orders/order.ts:6 [dead-method] Order.sum in src/orders/order.ts is public, but only Order itself calls it. Make it private.
src/orders/order.ts:9 [dead-method] Order.cancel in src/orders/order.ts is public, but nothing calls it. Call it where it is meant to be used, or delete it.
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

| What calls the method | Fix |
| --- | --- |
| Nothing | Look for code that should call it, such as code that does the same job another way. If there is none, delete it. |
| Only its own class | Make it `private`. TypeScript's `noUnusedLocals` then reports it when the class stops calling it. |
| Only its own class, and a subclass overrides it | Make it `protected`, so the subclass can still override it. |
| Only tests | Delete it with its tests. |

When an interface or base class in the project declares the method, take it off that type too. If a library calls the
method by name without a type that declares it, add the name to `ignore`.

## What counts

- A call is matched by name alone: `store.read()` counts for the `read` of every class, so a method called through
  an interface isn't reported. A dead method that shares its name with a live one is missed.
- Reading the name counts as a call: `order.total`, `const { total } = order`, and the string `'total'`, as in
  `order['total']()`. A name put together at run time isn't seen.
- A method that both tests and its own class call isn't reported. A method of a class in a test file is reported only
  when nothing outside the class calls it.
- A method that a library's class or interface declares isn't judged, since the library may call it.
- A call from a subclass, such as `super.read()`, counts as a call from outside the class, so the method isn't reported.
- A class that the project offers its own users isn't judged: one exported from the `entry` of a module directly under
  `project`, or from the surface of a `public: true` module.
- Methods and function fields, `total = () => 0`, are judged. Getters, setters and methods named by an expression, such
  as `[Symbol.iterator]`, aren't.
- A call in a file that the config's `tsconfig` leaves out isn't seen.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `ignore` | `[]` | Names of methods that something outside the project calls, such as `toJSON`. |

## When not to use it

For classes whose methods a framework calls through decorators, or generated classes. Turn the rule off for that module.
