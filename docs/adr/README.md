# Architecture decision records

A technical choice gets a record when it is architecturally significant: it shapes warp's structure, its
non-functional characteristics such as performance or security, its dependencies, its interfaces, or how warp is built
([Nygard](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions)). What warp does for its
users, such as how the config language behaves, belongs in the doc that describes it, with the reasoning in its pull
request.

A record names its question and holds the choice as last assessed, on its date: the forces, the options weighed, the
decision, its consequences, and the facts it holds while. A reassessment rewrites the record in place, and git and its
pull request hold what it replaced.

Follow a record's decision. If a fact in its Holds while is no longer true, or a new option has appeared, say which,
propose a reassessment, and keep following the decision until a person agrees to one.

| # | Question | Decision |
| --- | --- | --- |
| [1](0001-which-tools-check-test-and-build-warp.md) | Which tools check, test and build warp | Vite+, with the pinned `tsc` for types and build |
| [2](0002-which-format-a-warp-config-is-written-in.md) | Which format a warp config is written in | YAML 1.2, holding no code |
| [3](0003-which-parser-warp-analyses-code-with.md) | Which parser warp analyses code with | The TypeScript 7.1 API |
