# Architecture decision records

A decision gets a record when it is architecturally significant: it shapes warp's structure, its non-functional
characteristics such as performance or security, its dependencies, its interfaces, or how warp is built
([Nygard](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions)). What warp does for its
users, such as how the config language behaves, belongs in the doc that describes it, with the reasoning in its pull
request.

A record is numbered, dated and has a status, then four sections: Context, Options considered, Decision and
Consequences. Once Accepted, it stays as written, and a later decision supersedes it with a new record.

| # | Decision | Status |
| --- | --- | --- |
| [1](0001-toolchain.md) | Vite+ for checks and tests, plain tsc for the build | Accepted |
| [2](0002-yaml-config.md) | The config is a YAML file | Accepted |
