# Changelog

## [0.14.2](https://github.com/yearofthedan/warp/compare/warp-v0.14.1...warp-v0.14.2) (2026-12-31)


### Bug Fixes

* **rules:** stop requires-too-broad reporting a slot an archetype passes to itself ([82581b5](https://github.com/yearofthedan/warp/commit/82581b527a5e1596708f2c953e8e7335d5b13582)), closes [#192](https://github.com/yearofthedan/warp/issues/192)

## [0.14.1](https://github.com/yearofthedan/warp/compare/warp-v0.14.0...warp-v0.14.1) (2026-12-24)


### Features

* **cli:** let the user set how many threads read files ([254a92e](https://github.com/yearofthedan/warp/commit/254a92ed6a14a9b04859f49f4294567e668d75ed))
* **reporters:** list a finding's uses, and link its rule's page ([56fb493](https://github.com/yearofthedan/warp/commit/56fb49317e372e6a3bb3b6cd05b1f89de726d87d)), closes [#161](https://github.com/yearofthedan/warp/issues/161)
* **rules:** report a public folder that names no surface ([a126c23](https://github.com/yearofthedan/warp/commit/a126c23ae4371bdd2f6d181b602cb05e6013a2a3))


### Bug Fixes

* **diff:** read a commit over the working tree, not from a copy ([1e40f27](https://github.com/yearofthedan/warp/commit/1e40f27a6e1f3da9128de6e61040c49ddbf5a900))
* **rules:** stop unrelated-methods splitting methods a base class uses together ([0512600](https://github.com/yearofthedan/warp/commit/0512600645736920fea967fe017bd627f5be4d28))


### Performance Improvements

* **diff:** re-read importers only when an edit changes what they can see ([82a5883](https://github.com/yearofthedan/warp/commit/82a5883d0431084168a12a1538e0ef96b5eda4c8))
* **diff:** skip the loosened check when the config is unchanged ([72e8844](https://github.com/yearofthedan/warp/commit/72e8844d8ee2d53ab1b5b64d62cdd193c4c6dd0f))

## [0.14.0](https://github.com/yearofthedan/warp/compare/warp-v0.13.1...warp-v0.14.0) (2026-12-24)


### ⚠ BREAKING CHANGES

* **rules:** a `duplicate-exposure` finding's key names only the barrel, and its details hold `modules`, `files` and `edges` in place of `module` and `to`.
* **rules:** `warp:dead-code` is now `warp:exposure`, which also turns on `unneeded-exposure` and `duplicate-exposure`. `warp:boundaries` no longer turns those two on: extend `warp:exposure` to keep them. `warp:cohesion` no longer turns on `unrelated-statements`: extend `warp:cohesion:opinionated` to keep it.
* **rules:** a setting that turns `dead-export` or `dead-method` off, or gives `dead-method` an `ignore` list, no longer covers code used only in its own file or class. Add the same setting for `overexposed-export` or `overexposed-method`.
* **rules:** 14 rules have new names. A config that uses an old name fails with an error that gives the new one:

### Features

* **rules:** lead each message with the fix to the code ([96d6da6](https://github.com/yearofthedan/warp/commit/96d6da6957a254193962c8c95257e1b21fed5ab9))
* **rules:** let a module keep joins on its data out of duplicated-join ([704a486](https://github.com/yearofthedan/warp/commit/704a486e80405408790112e624515b3bbf255cea))
* **rules:** let the method rules ignore decorated methods ([74c2e65](https://github.com/yearofthedan/warp/commit/74c2e653a090b43fb9afe6f5b99fe708aec3c3b5))
* **rules:** name each rule after the problem it finds ([ba70822](https://github.com/yearofthedan/warp/commit/ba70822e7896ec2bffc82884f71fcf79f1734a1a))
* **rules:** replace warp:dead-code with warp:exposure ([e80b9d4](https://github.com/yearofthedan/warp/commit/e80b9d4f80117225f193bb664a742259e57af96e))
* **rules:** report a file that only one other file uses much of ([81d73a7](https://github.com/yearofthedan/warp/commit/81d73a7bc4ffdc33f0f22177b96301f8e1c99c59))
* **rules:** report chains that use a module outside reach ([#173](https://github.com/yearofthedan/warp/issues/173)) ([bd238e2](https://github.com/yearofthedan/warp/commit/bd238e292ae49430b4a15b58088ff4868a6c1e27))
* **rules:** report duplicate-exposure once per barrel ([10e067f](https://github.com/yearofthedan/warp/commit/10e067faa697ad3efd4d4d27b354a231b37644c5))
* **rules:** split code used only in its own file or class out of the dead rules ([b3efdb8](https://github.com/yearofthedan/warp/commit/b3efdb8f3c20135968cfad1228bb2ab6e084b729))


### Bug Fixes

* **deps:** move from the TypeScript 7.1 beta to 7.1.2 ([ded31d7](https://github.com/yearofthedan/warp/commit/ded31d768959e6ba2edb06a9c09ec3af1d12b47c))
* **rules:** correct dead-method on overridden and static methods ([8b9a019](https://github.com/yearofthedan/warp/commit/8b9a019d4719f8b9baba7aa8701c9c1c51a23318))
* **rules:** don't count data fields of types in overshared-export ([965bc4f](https://github.com/yearofthedan/warp/commit/965bc4fe82969d5e15f17961b1b4d8c1107e79a2))
* **rules:** don't count names a file only passes on in over-familiar-file ([b21b073](https://github.com/yearofthedan/warp/commit/b21b073af70a833e2a2421c0e6fbee1cd8bcdf9e))
* **rules:** follow shorthand properties and skip directives when grouping code ([32a9f58](https://github.com/yearofthedan/warp/commit/32a9f58f3fab1a9caf65fe3046dd3d3d42ce12cc))
* **rules:** offer a dependency whose only loop runs through tests ([#177](https://github.com/yearofthedan/warp/issues/177)) ([3aa16cc](https://github.com/yearofthedan/warp/commit/3aa16cc26a2da603202c34150389ed4a43ac6a28))
* **rules:** report names in over-familiar-file only when a function calls two ([4539f10](https://github.com/yearofthedan/warp/commit/4539f10c6389243a36443cef02dd687c4f821052))

## [0.13.1](https://github.com/yearofthedan/warp/compare/warp-v0.13.0...warp-v0.13.1) (2026-12-23)


### Features

* **rules:** report exports nothing uses, in a warp:dead-code ruleset ([47a50f2](https://github.com/yearofthedan/warp/commit/47a50f205deae1f3dc2172671a161ecb7c57d76e))
* **rules:** report public methods nothing calls, in warp:dead-code ([c55763b](https://github.com/yearofthedan/warp/commit/c55763bf5ba43cd62d93b98402eb2b08f09c35b8))

## [0.13.0](https://github.com/yearofthedan/warp/compare/warp-v0.12.1...warp-v0.13.0) (2026-12-23)


### ⚠ BREAKING CHANGES

* **config:** the top-level key `root` in warp.yaml is now `project`. Rename it in a commit of its own: `warp diff` can't read a base config that says `root`, so it doesn't report a rule loosened in the same change. A test module on the project can't use `of: [self]` alone. Either add `inherited: true` and write `files` relative to each module's folder (`'**/*.test.ts'`, not `'src/**/*.test.ts'`), or name in `of` the modules the files test. Remove `requires`, `dependencies` and `exposes` from the project's `test` block. In a custom rule, `model.modules` leaves out the project, and `model.places` has the project and every module. `warp model --json` gives the project under `project`, apart from `modules`. Finding keys that named `root` or `(root)` name `project` or `(project)`.

### Features

* **cli:** stop when the running version isn't the one package.json asks for ([7aed2e7](https://github.com/yearofthedan/warp/commit/7aed2e7642a064c2b1e518496848f267de0e6b03))
* **config:** call the root `project`, and stop treating it as a module ([51f6dde](https://github.com/yearofthedan/warp/commit/51f6dde850d32d3947271f6686fcda6deb54bfe1))

## [0.12.1](https://github.com/yearofthedan/warp/compare/warp-v0.12.0...warp-v0.12.1) (2026-12-23)


### Features

* **config:** let modules inherit a test module ([0850ec7](https://github.com/yearofthedan/warp/commit/0850ec7a172c9bacfb9fbbf600fa778582432746))

## [0.12.0](https://github.com/yearofthedan/warp/compare/warp-v0.11.1...warp-v0.12.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* **config:** a module without exposes is open to the module that holds it, to tests that open that module with of, and through an open parent to whatever names the parent. Write exposes: [] on each module that has to stay closed, and delete each exposes: all. dead-config now reports each exposes: all. It reports a surface that nothing imports only where the module writes an entry or an exposes that narrows it.

### Features

* **config:** mark a module used from outside the project with public ([6e77ce6](https://github.com/yearofthedan/warp/commit/6e77ce6e434d222016e9486d6aa51cf5fe94f71e))
* **config:** open a module's surface unless exposes narrows it ([ea4c1ac](https://github.com/yearofthedan/warp/commit/ea4c1ac1e9814db63de4b678e470360444a9359d))
* **dead-config:** report a module that nothing imports ([0723c54](https://github.com/yearofthedan/warp/commit/0723c54f6709557e8b3defbb7a6b26ae57a82bbe))


### Bug Fixes

* **import-outside-reach:** advise a test's own use of an archetype before the archetype ([5237805](https://github.com/yearofthedan/warp/commit/5237805e7a831d4fe9343613ee74d8e29a154ca9)), closes [#129](https://github.com/yearofthedan/warp/issues/129)

## [0.11.1](https://github.com/yearofthedan/warp/compare/warp-v0.11.0...warp-v0.11.1) (2026-12-11)


### Features

* **blanket-requires:** report an archetype slot its uses fill with a whole group ([b856121](https://github.com/yearofthedan/warp/commit/b85612113724a98d6f3aa41c9cd8f3edf5a8550b))

## [0.11.0](https://github.com/yearofthedan/warp/compare/warp-v0.10.0...warp-v0.11.0) (2026-12-10)


### ⚠ BREAKING CHANGES

* **config:** requires belongs only to archetypes; an unfilled require is a load error instead of binding by name; a module's dependencies on a module with children now fences what is inside.
* **config:** test.provides takes named groups, such as { testing: [npm:vitest] }, and grants nothing until a test module names the group in its dependencies or an archetype takes it through test.requires.

### Features

* **advice:** offer a group where taking it adds no unused reach ([08240d7](https://github.com/yearofthedan/warp/commit/08240d707b26f0281f1982a2960221ad283408a4))
* **config:** fence modules with dependencies, fill slots as written, scope archetypes ([9f77d66](https://github.com/yearofthedan/warp/commit/9f77d664b2752c9d3fd12532ef144c832496858c))
* **config:** fence test modules that hold modules, and move a fence entry only tests use ([6536720](https://github.com/yearofthedan/warp/commit/6536720164fd5b1d87646df4819360e6b632879e))
* **config:** provides declares opt-in named groups ([f208c19](https://github.com/yearofthedan/warp/commit/f208c196fde01bf42ce5c4ab744eb0ed0ffec078))
* **dead-config:** flag a use's test extras its tests never import ([8683a7d](https://github.com/yearofthedan/warp/commit/8683a7d1a117840bacb541766e1c98907ab60ab2))

## [0.10.0](https://github.com/yearofthedan/warp/compare/warp-v0.9.1...warp-v0.10.0) (2026-12-05)


### ⚠ BREAKING CHANGES

* **model:** a test module inside another test module no longer reaches what the outer one's dependencies and of name. Name what it needs in its own dependencies or of. Advice for an import of the module above a nested test module now offers of on that test module.

### Features

* **model:** keep a test module's dependencies and of to itself ([c2f562f](https://github.com/yearofthedan/warp/commit/c2f562f06e5a5fcd29f02dad032fe476362361a9))
* **model:** print each module's and archetype's description ([ad2d296](https://github.com/yearofthedan/warp/commit/ad2d296830b45fb0528aa488849d9c5b1e666ec0))

## [0.9.1](https://github.com/yearofthedan/warp/compare/warp-v0.9.0...warp-v0.9.1) (2026-12-04)


### Bug Fixes

* **model:** fill {name} for an instance whose dir names its folder ([5ba5500](https://github.com/yearofthedan/warp/commit/5ba550043c55b69538f520397c0e8b90c61eb8e8))

## [0.9.0](https://github.com/yearofthedan/warp/compare/warp-v0.8.0...warp-v0.9.0) (2026-12-04)


### ⚠ BREAKING CHANGES

* **model:** a test module may no longer share a name with a module beside it; rename one, e.g. a root test module `orders` beside
* **model:** a files module no longer takes a test block, and of: [self] no longer opens the files modules beside a test. To keep a test's reach:
    - move a files module's tests beside it, opening it with of, e.g.
      `tooling: { files: '*.ts', test: { modules: { tests: { files: '*.test.ts' } } } }` becomes
      `tooling: { files: '*.ts' }` plus a test module `toolingTests: { files: '*.test.ts', of: [tooling] }`;
    - add to of each module beside the tests whose files they import past its
      exposes, e.g. `of: [self, logic]`;
    - add to dependencies what the tests import that only a module beside them
      named, e.g. `dependencies: [errors]`.
    A finding on a test that imports a part's private file says to add the part
    to its of.
* **model:** a test module no longer reaches its holder's files or the modules beside it. To keep a test module's reach:
    - add `of: [self]` to each test module that tests the module declaring it,
      e.g. `test: { modules: { tests: { files: '*.test.ts', of: [self] } } }`;
    - add to `dependencies` the modules a test helper module imports, e.g.
      `runner: { dir: src/test-helpers/runner, dependencies: [drivers, domain] }`.
    A finding on a test that reaches inside its own module says to add self to
    its `of`. A module named `self` is a load error.

### Features

* **model:** hold test code to what it names, and open its own module with of: [self] ([fb1b04d](https://github.com/yearofthedan/warp/commit/fb1b04db852a742123fe78536f05db0511b61f9c))
* **model:** let of open any module by dotted path, from any test module ([de60907](https://github.com/yearofthedan/warp/commit/de60907afeb03e0b0a17eef00e770cf65d8b3571))
* **model:** open a module's parts to its tests with of, and drop the test block on files modules ([1424fe2](https://github.com/yearofthedan/warp/commit/1424fe28c12e3d0f739dad52740c64869ef828ce))


### Bug Fixes

* **language:** say where a files module's tests go when it has a test block ([5871498](https://github.com/yearofthedan/warp/commit/5871498720b465039afc0a09c0d567fbe148f9c0))

## [0.8.0](https://github.com/yearofthedan/warp/compare/warp-v0.7.0...warp-v0.8.0) (2026-12-03)


### ⚠ BREAKING CHANGES

* **rules:** replace package-spread with package-glob
* **export-surface:** judge each module on the names declared in its own files

### Features

* **cognitive-complexity:** ask for the separate ideas to be named ([626854b](https://github.com/yearofthedan/warp/commit/626854bbf24df4d53d9b6e42274b4e0b36f03f37))
* **diff:** report findings that a loosened rule setting hides ([d6686a7](https://github.com/yearofthedan/warp/commit/d6686a794bd912deaccb772cfbfdc9614f0a31a2))
* **export-surface:** judge each module on the names declared in its own files ([5c8b5e6](https://github.com/yearofthedan/warp/commit/5c8b5e6d5a989317b208b74096f9035e612e51e4))
* **module-dependencies:** fall back to the shallowest submodule's file ([b100425](https://github.com/yearofthedan/warp/commit/b1004253fbf5837a9b3fab62d2ff897d6f47a359))
* **module-dependencies:** put a parent's finding in a file it owns ([324c1d6](https://github.com/yearofthedan/warp/commit/324c1d6e34dca1ffa6117e6c07469b776e8f3120))
* **rules:** add repeated-derivation, the same join on other modules' data made in several modules ([a3df9a9](https://github.com/yearofthedan/warp/commit/a3df9a950826eaec6a50b3fd5b7f89e52eff4f76))
* **rules:** name the role and the rule's own setting in finding guidance ([df68850](https://github.com/yearofthedan/warp/commit/df6885015546d86e402e92ae798e4705211a30c3))
* **rules:** replace package-spread with package-glob ([400fe77](https://github.com/yearofthedan/warp/commit/400fe77d1d44bf9ab14f8402ba2d3c9ac853c0d0))


### Bug Fixes

* **diff:** leave loosened findings out of --fail ([61edcdc](https://github.com/yearofthedan/warp/commit/61edcdccb4f81bd47dcf4f7b7f97ce936e8f928f))

## [0.7.0](https://github.com/yearofthedan/warp/compare/warp-v0.6.0...warp-v0.7.0) (2026-11-29)


### ⚠ BREAKING CHANGES

* **rules:** a config naming unused-declaration must use dead-config, and warp diff baselines keyed on the old id read as new findings once.
* **rules:** a config naming no-cycle or no-cross-module-reexport must use the new ids, and warp diff baselines keyed on the old ids read as new findings once.
* **rules:** a config naming no-double-export must use surface-overlap, and warp diff baselines keyed on the old id read as new findings once.
* **rules:** a config naming unclassified, dependency-direction or module-externals must use the new ids, and warp diff baselines keyed on the old ids read as new findings once.

### Code Refactoring

* **rules:** rename no-cycle and no-cross-module-reexport ([007328d](https://github.com/yearofthedan/warp/commit/007328d428aff54a006686187234ed5ea109fdcd))
* **rules:** rename no-double-export to surface-overlap ([e092f6e](https://github.com/yearofthedan/warp/commit/e092f6ed945bce498e75f60123a4c4639d324471))
* **rules:** rename three rule ids to name the finding ([ee6f28d](https://github.com/yearofthedan/warp/commit/ee6f28d5b151f8c5c0776f9597737142a60bdc65))
* **rules:** rename unused-declaration to dead-config ([79dac56](https://github.com/yearofthedan/warp/commit/79dac5656309cc89f2c59bec64857797ea5f684b))

## [0.6.0](https://github.com/yearofthedan/warp/compare/warp-v0.5.1...warp-v0.6.0) (2026-11-29)


### ⚠ BREAKING CHANGES

* warp:recommended and warp:utility are gone. Extend

### Features

* add package-spread, counting the children of a module that import one npm package ([6fae841](https://github.com/yearofthedan/warp/commit/6fae84103c5fc2be10178bdc41848611693d8d60))
* add unused-export, reporting names on a module's chosen surface no other module imports ([52fff65](https://github.com/yearofthedan/warp/commit/52fff657af7f7657d66214ac8e7b688764b6ad51))
* count node: built-ins in package-spread, and turn it off on warp's adapters ([4bb6e50](https://github.com/yearofthedan/warp/commit/4bb6e50cbc373ae26e335a4d0be09afdda22c329))
* split the built-in rulesets by rule class ([2143ac3](https://github.com/yearofthedan/warp/commit/2143ac3d7bae0ecaef1126fa490df1140f0e1ff7))


### Bug Fixes

* count the members used through a namespace import in export-surface ([57fafcb](https://github.com/yearofthedan/warp/commit/57fafcb10b6a27116e66d36ee9b6c0d83961f6f7))
* link a guard clause to the statement it guards in function-cohesion ([4fc5c31](https://github.com/yearofthedan/warp/commit/4fc5c3191641c64f1b8b3d134b8f0ffd1c748b12))

## [0.5.1](https://github.com/yearofthedan/warp/compare/warp-v0.5.0...warp-v0.5.1) (2026-11-27)


### Features

* add class-cohesion, judging a class by how its methods share state ([25f72bf](https://github.com/yearofthedan/warp/commit/25f72bf8095aef030c553ec0651fa00b20b9c534))
* add export-consumers and export-spread, with the warp:utility ruleset ([206bc9a](https://github.com/yearofthedan/warp/commit/206bc9ab895d0934149fb511dd3dc16f41930d98))
* add export-surface, counting the names other modules import from a module ([afc12c7](https://github.com/yearofthedan/warp/commit/afc12c72479553c81a33b2a4891fbae70fabd36e))
* add module-dependencies, counting the boundaries a module's imports cross ([2a04e2c](https://github.com/yearofthedan/warp/commit/2a04e2c33aab4515851de9bc6228fe691c646045))
* add module-size, totalling the lines in a module's own files ([ca263ba](https://github.com/yearofthedan/warp/commit/ca263ba4e1481c071e55640d00841a41454376f9))
* name modules in a rule option as dependencies do ([91ed4b7](https://github.com/yearofthedan/warp/commit/91ed4b7535c9e4b55fae547ec37041125d462682))
* record imports by exported name, one edge for values and one for types ([261afd4](https://github.com/yearofthedan/warp/commit/261afd4012d7ae1a7674146b9ad36c474105e539))
* record member chains, and count export-consumers per member ([fd17ed7](https://github.com/yearofthedan/warp/commit/fd17ed76d74c88033206062a6466db0dd51e64c0))

## [0.5.0](https://github.com/yearofthedan/warp/compare/warp-v0.4.1...warp-v0.5.0) (2026-11-27)


### ⚠ BREAKING CHANGES

* `rulesets.default`, a ruleset's `on:` and `test:` keys, and the `--ruleset` flag are removed. A plugin's rules no longer run until a ruleset turns them on.

### Features

* bind rulesets where they apply in the module tree ([e18e9b6](https://github.com/yearofthedan/warp/commit/e18e9b6365d060b27a65deb91b6bd2f885d5b6ef))
* follow import(), require() and import = require() with literal specifiers ([b872215](https://github.com/yearofthedan/warp/commit/b87221557583c179c9f52382d9c0f4e684d99f8d))
* name the inner modules that use a dependency their parent never does ([b4b17c5](https://github.com/yearofthedan/warp/commit/b4b17c507542c4aa2ae39bd751eb83bbd8829fb9))
* refuse '*': on, so a rule comes on only where it is named ([f1d6749](https://github.com/yearofthedan/warp/commit/f1d674962308ee2694a8a77317a8bb4c9079db30))
* take a list as a ruleset that only extends ([7f46132](https://github.com/yearofthedan/warp/commit/7f46132464f475f0fe8ac84ae2e650de5adcedc6))
* take off as a ruleset that turns every rule off ([7bbbca6](https://github.com/yearofthedan/warp/commit/7bbbca642772ab8d4c2f48dc757db1ea85695bcc))


### Bug Fixes

* let off and '*': off be settings that reset nothing ([8f4d86f](https://github.com/yearofthedan/warp/commit/8f4d86f3281c9d92e33a19e9c911afcb9e711868))

## [0.4.1](https://github.com/yearofthedan/warp/compare/warp-v0.4.0...warp-v0.4.1) (2026-11-26)


### Features

* **cli:** say so when no rule is on ([e0802f7](https://github.com/yearofthedan/warp/commit/e0802f7069bd4c0585ec657f8c28192280d32fc2))
* find the nearest warp.yaml in the current folder or above it ([32dd765](https://github.com/yearofthedan/warp/commit/32dd76516ee3e838f01a710d11ed7753578faccb))


### Bug Fixes

* **advice:** bind a requires at every use, one with no instance yet ([eda1e1a](https://github.com/yearofthedan/warp/commit/eda1e1a46936b732b57eef14a14ee96ceefd5e68))
* **advice:** name a shadowed module with top., and refuse top. naming itself ([8afdbb9](https://github.com/yearofthedan/warp/commit/8afdbb975d477f6fc62037fc11758914da767d4b))
* **advice:** offer exposing a private file as a choice, and give a test file's real reason ([2af21ed](https://github.com/yearofthedan/warp/commit/2af21edfcfc249e2e6f478ade23e347cc57f4317))
* **advice:** require through an inline module that holds the archetype ([48982d8](https://github.com/yearofthedan/warp/commit/48982d8bb09114cca362690938d10a4a6ea666c2))
* clearer output for loose files, rule pages and the getting-started tsconfig ([a015004](https://github.com/yearofthedan/warp/commit/a015004c1022506c312bca5ec8ecc0c8572767cb))
* **cli:** count warp:recommended as on when a ruleset turns some rules off ([00b163c](https://github.com/yearofthedan/warp/commit/00b163cd51ffee9c6ef4cff4cce3d71ffde1a135))
* **cli:** keep git's error out of the output outside a repository ([2baabdf](https://github.com/yearofthedan/warp/commit/2baabdf38791a56eb60dfb7031abfb7bc0822b94))
* **config:** hint at requires or npm: when a name is not in scope ([7e58729](https://github.com/yearofthedan/warp/commit/7e5872986200c0fcce83d85bc294094351a9dcac))
* **config:** name a files module's test module by its dotted name ([1e04d03](https://github.com/yearofthedan/warp/commit/1e04d03e3684cf1bb24db0839005f42560b0bdc3))
* **config:** point an error about a modules block at its line ([b46993d](https://github.com/yearofthedan/warp/commit/b46993d58a36522d5ed83ac72b82d5d8ed272567))
* **config:** put every config error at its warp.yaml line ([c0d0c85](https://github.com/yearofthedan/warp/commit/c0d0c8510663f489a946881e39b6e318e5a64784))
* **config:** refuse a module that shadows an input ([57b4202](https://github.com/yearofthedan/warp/commit/57b42029283b0888387f7e3947219c2edeebc39d))
* **model:** fill {name} inside an inline module from the instance that holds it ([e02b1c3](https://github.com/yearofthedan/warp/commit/e02b1c3e9c50ce9694161d46375795fa2d7aa414))
* **unused-declaration:** judge a binding with the requires it fills ([ca772dd](https://github.com/yearofthedan/warp/commit/ca772ddb12d3bed8e0d599bcf3557c3083c836ff))

## [0.4.0](https://github.com/yearofthedan/warp/compare/warp-v0.3.0...warp-v0.4.0) (2026-11-25)


### ⚠ BREAKING CHANGES

* drop mirrored test modules, which the YAML language has no form for
* read the config from warp.yaml, with names scoped like the language
* **model:** a dir() test module no longer counts as files('x/**'), so a sibling files('x/*.dsl.ts') no longer reaches into its folder; declare it inside with contains().
* **model:** give test code its own surface with testExposes

### Features

* **model:** give test code its own surface with testExposes ([a56a304](https://github.com/yearofthedan/warp/commit/a56a304e841dbe4c3c586deb7dcb57ec86a2850d))
* **model:** let a dir() test module hold test modules of its own ([c5eaf70](https://github.com/yearofthedan/warp/commit/c5eaf704c90fd50c5a6c91daea6de7593c91a66c))
* point load errors and finding advice at their lines in warp.yaml ([c26729b](https://github.com/yearofthedan/warp/commit/c26729bfd5910bbacdc066264fe5ca8b041d5039))
* read the config from warp.yaml, with names scoped like the language ([5dbf57b](https://github.com/yearofthedan/warp/commit/5dbf57b5d7ff4d067f0abda8e64d05cf96992b74))


### Bug Fixes

* **model:** leave a test folder out of the test kit it inherits ([027d15d](https://github.com/yearofthedan/warp/commit/027d15de4df29d37b6b1c99a2c052149d0683285))
* offer a require through each archetype between a module and what it needs ([c048b61](https://github.com/yearofthedan/warp/commit/c048b61abf7c42375707942d8afc079c6667b35a))
* offer no fix that closes a cycle through other modules, and name packages as written ([96f5e0d](https://github.com/yearofthedan/warp/commit/96f5e0dd4b77ee038ae99a8c27e6a0ffe15a7a50))


### Code Refactoring

* drop mirrored test modules, which the YAML language has no form for ([b011713](https://github.com/yearofthedan/warp/commit/b0117130ed716c03c5b2921d2cb842a87550d57d))

## [0.3.0](https://github.com/yearofthedan/warp/compare/warp-v0.2.0...warp-v0.3.0) (2026-11-24)


### ⚠ BREAKING CHANGES

* **model:** `defineConfig({ tests })` is removed.
* **model:** `.tests()` is removed. Declare test code with `.testModule()` and shared test reach with `.testUsing()`. A file the config's `tests` patterns match that no test module claims is a config error.

### Features

* count a top-level module's entry as used ([9cd0b32](https://github.com/yearofthedan/warp/commit/9cd0b32da97ea6450ccd1260cfca2f256c38496d))
* give findings advice the config can follow ([9e242c9](https://github.com/yearofthedan/warp/commit/9e242c9304ef97863728ae4aa293a7571f11e4fe))
* **model:** drop the config's tests key ([5a1c44b](https://github.com/yearofthedan/warp/commit/5a1c44b2337c744a017788b696a843bb385bc43d))
* **model:** replace test layers with test modules and test kits ([6e4cd34](https://github.com/yearofthedan/warp/commit/6e4cd3450cd506b8f3f993c4a597aebaa380a7f7))
* report relative imports that resolve to no file, and skip warp's own config ([d905869](https://github.com/yearofthedan/warp/commit/d905869ec0cbafb9b040b3a366c688a9be16e9c5))

## [0.2.0](https://github.com/yearofthedan/warp/compare/warp-v0.1.0...warp-v0.2.0) (2026-11-23)


### ⚠ BREAKING CHANGES

* configs and custom rules import from '@yearofthedan/warp' instead of 'warp'.
* name the rules API rules and warp's own rules builtins
* count type-only imports in no-cycle and unit-cycle by default
* remove mustImport until a project needs required imports
* declare required imports on parts and set unclassified in rulesets
* keep rule settings in rulesets and remove kinds configs

### Features

* add test layers to archetypes ([2e96ca0](https://github.com/yearofthedan/warp/commit/2e96ca0477484d4cd99c89d9455c81b67a16fac3))
* archetype config builders with load-time checks ([5e226d9](https://github.com/yearofthedan/warp/commit/5e226d94b5e0946b3e44cd5ba1c8d7211a4034a3))
* count check findings by rule and module ([57c90dd](https://github.com/yearofthedan/warp/commit/57c90dda41009018c8c7e89f90a769f7b70164e9))
* count type-only imports in no-cycle and unit-cycle by default ([4640a46](https://github.com/yearofthedan/warp/commit/4640a46203697a95e8b0215b681d6294554cbe2b))
* declare required imports on parts and set unclassified in rulesets ([00147b7](https://github.com/yearofthedan/warp/commit/00147b79a2f76190df33f862929c70a9a13e8b8d))
* flag double exports on a surface instead of private re-exports ([50fe79b](https://github.com/yearofthedan/warp/commit/50fe79bf6c082aad63b97e27408ba06dbd4e0b68))
* gate comments and docs in ./do check ([69ba887](https://github.com/yearofthedan/warp/commit/69ba8879ab75c14dabdc2c5f3f5b7d2370fb4298))
* judge imports on archetype configs against each file's reach ([4cb50d6](https://github.com/yearofthedan/warp/commit/4cb50d682a8ef381c360253c01d985f8fb62153b))
* judge package imports and surface re-exports in archetype configs ([d4905a8](https://github.com/yearofthedan/warp/commit/d4905a8fd62827a2ba45d84fe89ab38af35e4a70))
* keep rule settings in rulesets and remove kinds configs ([7ddb0ca](https://github.com/yearofthedan/warp/commit/7ddb0ca29fe1a8df639f3d7b8100b491eda06329))
* **omp:** say once when warp is unavailable instead of staying silent ([a6ffc0c](https://github.com/yearofthedan/warp/commit/a6ffc0cc49be09bea10aacbbb1aec2574537ab10))
* publish as @yearofthedan/warp ([4694ffc](https://github.com/yearofthedan/warp/commit/4694ffcedd3457d451357e65159fe136bdb3c21c))
* remove mustImport until a project needs required imports ([d252b4a](https://github.com/yearofthedan/warp/commit/d252b4a844a3294fd9f59adb78295691012c8dbb))
* report each import loop once, shown in diff at the import that closed it ([e774bb1](https://github.com/yearofthedan/warp/commit/e774bb1cd0bafc318c0b76bc01796634e5f9b616))
* report only what changed since the last run with diff --since-last-run ([a3321f1](https://github.com/yearofthedan/warp/commit/a3321f115647d665b8141144e9a6b39fd32b4f6f))
* report pass-through re-exports in archetype configs ([70f7573](https://github.com/yearofthedan/warp/commit/70f757376d7967a8fb5f1ebf1b7337f3a43a0beb))
* report unused using entries, surfaces and empty modules ([944c229](https://github.com/yearofthedan/warp/commit/944c229d86380eeece5cf0405befad8520b29136))
* resolve archetype configs into units and parts ([a700933](https://github.com/yearofthedan/warp/commit/a7009331e18c10ee11683cd682b28b506a0b0bb4))
* reuse each file's facts between runs ([c1ccf83](https://github.com/yearofthedan/warp/commit/c1ccf8346fef387f8ee9edd8c09a14b6c426328c))
* rule settings, mustImport and cycles on archetype configs ([9cbd50b](https://github.com/yearofthedan/warp/commit/9cbd50b27cbcfc0e326ae444321ff907665a303f))
* run plugins' rules on archetype configs ([9d3aa50](https://github.com/yearofthedan/warp/commit/9d3aa50525a8434043882016201b045164d9798e))
* run the built-in rules on archetype configs through the rule contract ([ca65ff3](https://github.com/yearofthedan/warp/commit/ca65ff38f9d8bfb097e036a60fcc0ebf135bcacb))
* tell Claude once when warp fails in the claude-hook reporter ([9c100ef](https://github.com/yearofthedan/warp/commit/9c100efc77f4ae5cf444bfb0252b0dbfb8421ea1))


### Bug Fixes

* escape repository text and bound what agents are shown ([a458c89](https://github.com/yearofthedan/warp/commit/a458c89466fad16f7e8f9514c498c3ed1cac7d03))
* export a ref's files for diff without a git worktree ([6560d3e](https://github.com/yearofthedan/warp/commit/6560d3e04e93d9f162981c4def3b517e01ea813a))
* let conventional root files follow their convention in the docs check ([e72dbc0](https://github.com/yearofthedan/warp/commit/e72dbc0a54a0d5942dd4bfa2a4568eac78fdcc37))
* **model:** point tied folder globs at dir() ([a50ec6c](https://github.com/yearofthedan/warp/commit/a50ec6c20fe70897ab292f450f1f7ccb38e99232))
* redo cached facts when resolved compiler options or package files change ([beb3d69](https://github.com/yearofthedan/warp/commit/beb3d6957480874f3feca250baf2a667607b9b39))
* say an import of a loose file is to a file in no module yet ([f615e0a](https://github.com/yearofthedan/warp/commit/f615e0ab05e8cf343260a45ece6f1546ce95f273))


### Code Refactoring

* name the rules API rules and warp's own rules builtins ([7ebad8a](https://github.com/yearofthedan/warp/commit/7ebad8aa412392a17b2af11951312664b5fcdd13))
