# unrelated-methods

Report a large class whose methods fall into unrelated groups.

A class can hold two jobs: one set of methods works on some fields, another set on others, and nothing joins them. Each
job then has to be read and changed around the other. [`unrelated-file-parts`](../unrelated-file-parts/README.md) sees
such a class as one member of its file, and [`unrelated-statements`](../unrelated-statements/README.md) sees each method
alone.

## Example

With `rules: { unrelated-methods: { maxLines: 4 } }` in a ruleset.

Incorrect code:

```ts fragment
// src/server.ts
export class Server {
  #handlers = new Map<string, string>();
  #transportId = 0;

  addHandler(pattern: string) {
    this.#handlers.set(pattern, pattern);
  }
  getHandler(pattern: string) {
    return this.#handlers.get(pattern);
  }

  setTransportId(id: number) {
    this.#transportId = id;
  }
  send(packet: string) {
    return `${this.#transportId}:${packet}`;
  }
}
```

```text
src/server.ts:1 [unrelated-methods] Class Server in src/server.ts:1 is 18 lines, 12 of them in methods that use its state (tripwire 4), and its methods fall into 2 groups that share no fields or calls: [addHandler, getHandler] (lines 5-10); [setTransportId, send] (lines 12-17). Each group can become its own class.
```

Correct code, one class per group:

```ts fragment
// src/server.ts
export class Handlers {
  #handlers = new Map<string, string>();

  add(pattern: string) {
    this.#handlers.set(pattern, pattern);
  }
  get(pattern: string) {
    return this.#handlers.get(pattern);
  }
}

export class Transport {
  #id = 0;

  setId(id: number) {
    this.#id = id;
  }
  send(packet: string) {
    return `${this.#id}:${packet}`;
  }
}
```

## How to fix

Move each group the message names into a class of its own, or connect the groups if they are one idea.

[Fixing findings](../../../../docs/fixing-findings.md) helps you choose between a code fix, a config change and an exception.

## What counts

The measure is LCOM4. Two methods are linked when they use the same field, one calls the other through `this` or the
class name, or a method inherited from a base class uses both. A method linked to no field, directly or through other
methods, is in no group.

- Static and instance members are judged together, so a static cache beside instance work is a group of its own.
- Fields include `#private` ones, constructor parameter properties, and those inherited from a base class. A field's
  initializer links it to what it reads.
- Getters and setters link the fields they touch. They are not methods here, so a class of fields and accessors passes
  at any size.
- An arrow-function property is a method.
- An inherited method, accessor or field initializer links the members of this class it uses, itself or through other
  inherited members. One that the class overrides, or that comes from a package, links nothing.
- The constructor, abstract methods, `super` calls, the class's own calls to inherited methods, and nested `function`s
  link nothing.

A class's size is the lines of the methods in its groups. The finding's value is the number of groups.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `maxLines` | `100` | A class is checked once its methods that use state are longer than this. |

## When not to use it

For a class that is a registry of independent settings by design, with a `getX` and `setX` method per field. Turn the
rule off for that module.
