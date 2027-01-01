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
- [docs/adr/](docs/adr/README.md): why each technical choice was made, the facts it holds while, and how to follow
  a record. Read the record before changing what it decided.
- [CONTRIBUTING.md](CONTRIBUTING.md): running a clone, the checks and test tiers, and what the dependency and CI settings are for.
- [warp.yaml](warp.yaml): warp's own structure. Read [docs/good-config.md](docs/good-config.md) before changing it. A
  built-in rule is an instance of its `rule` or `configRule` archetype, and its page gets a row in
  [docs/rules.md](docs/rules.md).

## Running tasks

Every task runs through `./do`, never the tools underneath. A new task is a file in `scripts/`, never a `package.json`
script. A dependency is added with `./do add`, never `pnpm add`: it audits what the resolution brought in first. A new
runtime dependency needs a decision record ([Dependencies](CONTRIBUTING.md#dependencies)).

## Comments

A comment takes one of two forms, apart from text a tool reads, such as a task's `# help:` line:

- `simplified: <the limit>; upgrade when <check>`, where warp's code has to change for the comment to go;
- `workaround: <the tool and version, and what it gets wrong>; remove when <check>`, where someone else's has to.

`<check>` is a condition a reader can look up and answer yes or no. `./do check` enforces the forms in JavaScript and
TypeScript only, so check comments in YAML and shell yourself.

## How work lands

- A change lands by a push to `main`, once `./do check` passes on it. If the push is refused because `main` moved, rebase
  onto `origin/main`, run the check again, then push.
- A pull request, such as Renovate's or release-please's, is merged with a merge commit or squash.
- Commit subjects are [conventional commits](https://www.conventionalcommits.org/): release-please reads them to
  version and write the changelog, and the `commit-msg` hook refuses any other subject.

## Dated records stay as written

A change across the repo, such as a find and replace, leaves dated records as they are: commit messages and merged
pull requests' bodies hold what was true when written.
