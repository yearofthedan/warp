# dead-method

Report a public method that nothing calls, or that only tests call.

A method left behind by an edit is still read, tested and kept working by everyone who changes the class. One that was
meant to be called and isn't can be a bug, such as a permission check that never runs.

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
    return this.prices.reduce((sum, price) => sum + price, 0);
  }
  cancel() {}
}
```

```text
src/orders/order.ts:6 [dead-method] Order.cancel in src/orders/order.ts is public, but nothing calls it. Call it where it is meant to be used, or delete it.
```

Correct code:

```ts fragment
// src/orders/order.ts
export class Order {
  constructor(private readonly prices: number[]) {}
  total() {
    return this.prices.reduce((sum, price) => sum + price, 0);
  }
}
```

## How to fix

| What calls the method | Fix |
| --- | --- |
| Nothing | Look for code that should call it, such as code that does the same job another way. If there is none, delete it. |
| Only tests | Delete it with its tests. |

When an interface or base class in the project declares the method, take it off that type too. If a library calls the
method by name without a type that declares it, add the name to `ignore`. If a framework calls it because of a decorator,
add the decorator to `ignoreDecorators`.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

- A call is matched by name alone: `store.read()` counts for the `read` of every class, so a method called through
  an interface isn't reported. A dead method that shares its name with a live one is missed.
- Reading the name counts as a call: `order.total`, `const { total } = order`, and the string `'total'`, as in
  `order['total']()`. A name put together at run time isn't seen.
- A method that its own class calls isn't dead. [`overexposed-method`](../overexposed-method/README.md) reports it when
  nothing outside the class calls it.
- A method that a library's class or interface declares isn't judged, since the library may call it.
- A class that the project offers its own users isn't judged: one exported from the `entry` of a module directly under
  `project`, or from the surface of a `public: true` module.
- Methods and function fields, `total = () => 0`, are judged. Getters, setters and methods named by an expression, such
  as `[Symbol.iterator]`, aren't.
- A call in a file that the config's `tsconfig` leaves out isn't seen.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `ignore` | `[]` | Names of methods that something outside the project calls, such as `toJSON`. |
| `ignoreDecorators` | `[]` | Decorators that make a framework call the method, such as `npm:@nestjs/common#Get`. |

### `ignoreDecorators`

```yaml
project:
  ruleset:
    extends: [warp:exposure]
    rules:
      dead-method: { ignoreDecorators: ['npm:@nestjs/common#Get', 'web#AdminGet'] }
  modules:
    web: { dir: src/web }
```

- An entry is the package or module a decorator comes from, `#`, and the name it is exported under. Packages and
  modules are named as in [`dependencies`](../../../../docs/config.md#names), without surfaces.
- An import that renames the decorator still matches, and a decorator called `Get` from elsewhere doesn't.
- A package's entry covers its subpaths too: `npm:@nestjs/common#Get` matches a `Get` imported from
  `@nestjs/common/http`.
- `web#AdminGet` covers a decorator declared anywhere in `web`, including the modules inside it.
- List each decorator by name. A `*` in the package or the name is refused, since a package also exports decorators that
  don't make anything call the method, such as `UseGuards`.
- A package's decorator that reaches the class through a project file's `export *` isn't matched.

## When not to use it

Turn the rule off for a module of generated classes.
