# What a good warp.yaml looks like

**Audience:** anyone, person or agent, writing or reviewing a `warp.yaml`.
**Purpose:** what belongs in the config, what to leave out, and the signs that a config or its codebase needs
rework.

A good `warp.yaml` states an architecture: the kinds of module a codebase is built from, and the limits on what each
may use. Leave the list of folders to the file system, and the meaning of the domain to the code and its docs.

## Test each line by deleting it

Would the project lose a decision if the line were gone? If not, leave it out.

| Line | Deleting it loses |
| --- | --- |
| `billing: { dir: billing, archetype: area, dependencies: [customers] }`, where no other area may use another | The decision that billing alone may use customers. Keep it. |
| `recruiting: { dir: recruiting, archetype: area }`, beside a `dir: '*'` module with the same settings | Nothing: the `*` module already covers the folder. |
| `description: The only module that imports pg`, on a module whose `dependencies` name `npm:pg` | Nothing: `dependencies` says so, and warp checks it. |

## State the rule for a kind, and name only the exceptions

When several folders play the same part, one declaration with `dir: '*'` makes each folder a module and states their
limits together, and an [archetype](config.md#archetypes) gives them a shared shape. This config names each folder and
repeats the same limits:

```yaml fragment
areas:
  dir: src/areas
  modules:
    billing: { dir: billing, entry: index.ts, dependencies: [customers] }
    customers: { dir: customers, entry: index.ts }
    payroll: { dir: payroll, entry: index.ts }
    recruiting: { dir: recruiting, entry: index.ts }
```

This one names the two folders that need a line of their own, then states the rule once for the rest:

```yaml fragment
areas:
  dir: src/areas
  modules:
    billing: { dir: billing, archetype: area, dependencies: [customers] }
    customers: { dir: customers, archetype: area }
    everyOtherArea: { dir: '*', archetype: area }

archetypes:
  area: { entry: index.ts }
```

Put the `dir: '*'` module last, with a key that says it covers the rest, such as `everyOtherArea`. Otherwise a reader
can take it for one more module beside `billing` and `customers`.

A folder gets a line of its own when:

- its limits differ from its kind's, as `billing`'s do; or
- another module may use it and not the rest of its kind, as `billing` may use `customers`.

The [modular monolith](examples/modular-monolith.md) works this config through. In warp's own
[`warp.yaml`](../warp.yaml), the `concept` archetype covers most folders of `src/domain`, and `facts` and `language`
have lines because their limits differ.

Folders that each play a different part, such as `domain`, `application` and `adapters`, each need a line, since each
has limits of its own.

## Say what a module is for in its description

`dependencies`, `exposes` and `ruleset` say what a module may do. A `description` adds what they can't: the module's
purpose, such as `Reading a TypeScript project into facts`. Leave it out where the module's name says enough.

## Expect it to change when the architecture does

A test is brittle when it breaks though the system's behaviour didn't change. A `warp.yaml` is brittle when it has to
change though the architecture didn't. Adding an entity to the domain, or another business area, adds one more of a kind
the config already describes, so the config should stay as it is.

The opposite failure is a config that allows too much. Like a test that passes whatever the code does, it lets the
architecture change and reports nothing. One area starting to use another would be such a change, so the config should
report it and leave you to decide.

| Change to the code | Has the architecture changed? | Change to the config |
| --- | --- | --- |
| A file added, moved or split inside a module | No | None |
| A new folder of an existing kind | No | None |
| A new import that the module's `dependencies` already allow | No | None |
| A module using another module, or a package, for the first time | Yes, if you accept it | A `dependencies` entry, or none if the design forbids it and the code changes instead |
| A new kind of module | Yes | A module or an archetype |

This is what separates a config from a snapshot of the import graph. A snapshot differs after any new import, and
updating it is the routine answer. A finding from warp asks whether the import or the rule is wrong, and [the answer
is often to change the code](fixing-findings.md#read-it-as-a-question-about-the-design). A config that lists every
folder with whatever it imports today is a snapshot too: a reviewer sees that an import was added, and nothing says
whether it should have been.

## Smells

Each of these is a reason to look, in the config first and then in the code it describes.

| Smell | What it often means | What to try |
| --- | --- | --- |
| More than about seven kinds of module side by side | A reader has to learn each kind before the structure makes sense, and some may differ only in name. Many modules of a few kinds read easily. The number is a rule of thumb. | Merge the kinds whose limits are the same. |
| Submodules named inside most modules | The config describes insides that `entry` or `exposes` already keeps private, or the outer modules each hold several ideas. | Name submodules only where a limit between them matters. Where many do, consider splitting the outer module. |
| Many modules of a single file each | One folder's code is divided in the config alone. [`module-size`](../src/builtins/code/module-size/README.md) totals each module by itself, so the folder can outgrow the limit with nothing reported. | Make the parts real folders, or leave them as one module. A single file with limits of its own, such as `main.ts` or a file of ports, is fine. |
| The config changes with most code changes | It is brittle: it lists the code as it is, or its boundaries cut through code that changes together. | State the rule for the kind. If the edits are mostly new `dependencies` between the same modules, reconsider the boundary between them. |
| Parts of the design start using each other and warp reports nothing | The config allows too much: one module holds parts that should be separate, or a `dependencies` entry allows more than was meant, such as every area where one was needed. | Draw the missing boundary, or name only what the module needs. |
| Descriptions that repeat `dependencies` | The description is standing in for a purpose nobody has stated. warp doesn't check it, so it can go stale. | Say what the module is for, or remove it. |
| Long `dependencies` lists or many exceptions | The code is tangled. | Fix the code, or [make each exception as narrow as its reason](fixing-findings.md#make-an-exception-as-narrow-as-its-true-reason). |
