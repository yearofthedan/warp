# Agents' guide

**Audience:** every agent working in this repo.
**Purpose:** tells an agent how work runs here and where the rest of the rules live.

warp checks a TypeScript codebase against a declared model of its modules, to keep it modular.
[docs/concepts.md](docs/concepts.md) defines its terms, and [docs/config.md](docs/config.md) is the source of truth
for the config language.

## Read before changing code

- [README.md](README.md): what warp does today and its CLI.
- [docs/vision.md](docs/vision.md): what warp is for, and the principles a change to warp keeps.
- [docs/config.md](docs/config.md): the config language and rulesets. [docs/rules.md](docs/rules.md) lists the rules,
  and [docs/custom-rules.md](docs/custom-rules.md) covers plugins.
- [docs/concepts.md](docs/concepts.md): what each of warp's terms means, on one example.
- [docs/adr/](docs/adr/README.md): why each architectural decision was made. Read the record before changing what it decided.
- [CONTRIBUTING.md](CONTRIBUTING.md): running a clone, the checks and test tiers, and why each compiler, tool, CI and
  dependency setting is there.
- [warp.yaml](warp.yaml): warp's own structure. A built-in rule is an instance of its `rule` or `configRule`
  archetype, and its page gets a row in [docs/rules.md](docs/rules.md).

## Running tasks

Every task runs through `./do`, never the tools underneath. A new task is a file in `scripts/`, never a `package.json`
script. A dependency is added with `./do add`, never `pnpm add`: it audits what the resolution brought in first. A new
runtime dependency needs an ADR, since it ships to warp's users ([ADR 0001](docs/adr/0001-toolchain.md)).

## Comments

A comment carries one `why:` and one `until:` line naming something checkable; `./do comments` checks every file.

## How work lands

- Never push to `main`. A change lands by pull request, merged with a merge commit or squash.
- Commit subjects are [conventional commits](https://www.conventionalcommits.org/): release-please reads them to
  version and write the changelog, and the `commit-msg` hook refuses any other subject.

## Dated records stay as written

A change across the repo, such as a find and replace, leaves dated records as they are: merged pull requests' bodies
and decision records once Accepted hold what was true when written.
