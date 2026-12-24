# Vision

**Audience:** anyone, person or agent, new to warp.
**Purpose:** what warp is for and the principles its design follows, so a reader can judge a finding, a config or a
change to warp against them.

## What warp is for

A codebase stays easy to change while its parts stay separate: each module holds one idea, offers a small surface, and
depends on a few others in one direction. That structure wears down one reasonable edit at a time, and faster when
coding agents make most of the edits. warp holds it in place. A `warp.yaml` declares the codebase's modules, and warp
checks the code against them: `warp diff` after each edit, and `warp check` over the whole codebase in CI.

## The config is the structure doc

`warp.yaml` states the kinds of module a codebase is built from, what each may import and what it offers. A newcomer
reads the architecture there, and a change to the architecture is a change to the config, reviewed beside the code.
[good-config.md](good-config.md) says what makes a good one, and warp's own [`warp.yaml`](../warp.yaml) is an example.

The config also reports on the design. One that needs exceptions, long allow lists or path tricks is describing a
tangle, and the fix usually belongs in the code.

## Signals that hold each other in check

Each rule measures one thing, and any one measure pursued alone bends a design out of shape. warp's measures pull
against each other, so code that passes them together is modular from several sides at once.

| Rule | Pursued alone, it pushes toward | Rules that report the result |
| --- | --- | --- |
| [`oversized-module`](../src/builtins/code/oversized-module/README.md) | many small modules that lean on each other | [`too-many-dependencies`](../src/builtins/code/too-many-dependencies/README.md), [`module-cycle`](../src/builtins/code/module-cycle/README.md) |
| [`too-many-dependencies`](../src/builtins/code/too-many-dependencies/README.md) | a few large modules that do everything themselves | [`oversized-module`](../src/builtins/code/oversized-module/README.md), [`unrelated-file-parts`](../src/builtins/code/unrelated-file-parts/README.md) |
| [`chain-outside-reach`](../src/builtins/config/chain-outside-reach/README.md) | modules that list everything their code touches | [`too-many-dependencies`](../src/builtins/code/too-many-dependencies/README.md) |
| [`wide-interface`](../src/builtins/code/wide-interface/README.md) | a few broad exports that each do many jobs | [`unrelated-statements`](../src/builtins/code/unrelated-statements/README.md), [`unrelated-methods`](../src/builtins/code/unrelated-methods/README.md), [`complex-function`](../src/builtins/code/complex-function/README.md) |
| [`overshared-export`](../src/builtins/code/overshared-export/README.md) | consumers that copy what they need from a module's data | [`duplicated-join`](../src/builtins/code/duplicated-join/README.md) |
| [`over-familiar-file`](../src/builtins/code/over-familiar-file/README.md) | large files that hold several ideas | [`unrelated-file-parts`](../src/builtins/code/unrelated-file-parts/README.md), [`complex-function`](../src/builtins/code/complex-function/README.md), [`oversized-module`](../src/builtins/code/oversized-module/README.md) |

For example, splitting a 1,500-line module into ten passes `oversized-module`. If the ten still serve one idea, they
import each other across the new boundaries, and `too-many-dependencies` and `module-cycle` report it. A split that
holds is one where each part names an idea of its own.

## A finding is a question about the design

A limit is a tripwire: a finding marks code to look at, and the answer is a design decision. The code changes, the
config changes to match a design that has moved on, or an exception goes in as narrow as its reason.
[fixing-findings.md](fixing-findings.md) walks through each.

Limits are fixed numbers, set per kind of module, so a composition root and a module of shared helpers are each judged
by what they are.

## How warp is designed

- **Explicit and traceable.** Where a file sits says which module owns it, and the module's own `dependencies` say what
  it may reach. Every import warp allows traces to a line of the config.
- **Defaults in view.** A rule runs when a ruleset in the config names it, so the config shows every rule that judges a
  module, and how strictly.
- **Each module judged by its own settings.** A module's settings change how that module is judged, and leave every
  other module's findings as they were.
- **A small language.** Each key does one job, so a config reads plainly and people and agents write it correctly.
- **Any layout.** warp describes the structure a project has, such as [ports and adapters](examples/hexagonal.md),
  [nested components](examples/ui-components.md), [feature folders](examples/feature-folders.md) or a [modular
  monolith](examples/modular-monolith.md).
- **Built for the edit loop.** `warp diff` reports only what an edit made new or worse, and each finding says how to fix
  it, giving the code fix before the config change, so an agent can act on it after every edit
  ([agents-and-ci.md](agents-and-ci.md)).
