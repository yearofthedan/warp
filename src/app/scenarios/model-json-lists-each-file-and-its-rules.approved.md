Rule: model --json prints each module with its files, its loose files and its resolved rule settings.

```yaml warp.yaml
project:
  ruleset:
    extends: [warp:boundaries, warp:cohesion, warp:coupling]
  modules:
    domain: { dir: src/domain }
    ui: { dir: src/ui, dependencies: [domain] }
```

```ts src/domain/order.ts
export const order = 1;
```

```ts src/ui/view.ts
import { order } from '../domain/order.ts';
export const view = order;
```

```ts src/stray.ts
export const stray = 1;
```

```sh
warp model --json
```

```text stdout
{
  "project": {
    "children": [
      "src/domain",
      "src/ui"
    ],
    "looseFiles": [
      "src/stray.ts"
    ],
    "rules": {
      "unclaimed-file": {},
      "unresolved-import": {},
      "import-outside-reach": {},
      "chain-outside-reach": {},
      "package-outside-reach": {},
      "wildcard-package": {},
      "requires-too-broad": {},
      "cross-module-reexport": {},
      "file-cycle": {
        "types": "count"
      },
      "module-cycle": {
        "types": "count"
      },
      "dead-config": {},
      "complex-function": {
        "max": 15
      },
      "unrelated-methods": {
        "maxLines": 100
      },
      "unrelated-file-parts": {
        "maxLines": 200
      },
      "oversized-module": {
        "max": 1000
      },
      "overshared-export": {
        "max": 3
      },
      "scattered-use": {
        "max": 2,
        "ignore": []
      },
      "wide-interface": {
        "max": 20
      },
      "too-many-dependencies": {
        "max": 4,
        "ignore": []
      },
      "over-familiar-file": {
        "max": 2
      },
      "duplicated-join": {},
      "unrelated-statements": false,
      "dead-export": false,
      "dead-method": false,
      "overexposed-export": false,
      "overexposed-method": false,
      "unneeded-exposure": false,
      "duplicate-exposure": false,
      "undeclared-public-surface": false
    }
  },
  "modules": [
    {
      "id": "src/domain",
      "name": "domain",
      "kind": "dir",
      "archetype": "project.domain",
      "captures": {},
      "parent": "(project)",
      "children": [],
      "files": [
        "src/domain/order.ts"
      ],
      "looseFiles": [],
      "rules": {
        "unclaimed-file": {},
        "unresolved-import": {},
        "import-outside-reach": {},
        "chain-outside-reach": {},
        "package-outside-reach": {},
        "wildcard-package": {},
        "requires-too-broad": {},
        "cross-module-reexport": {},
        "file-cycle": {
          "types": "count"
        },
        "module-cycle": {
          "types": "count"
        },
        "dead-config": {},
        "complex-function": {
          "max": 15
        },
        "unrelated-methods": {
          "maxLines": 100
        },
        "unrelated-file-parts": {
          "maxLines": 200
        },
        "oversized-module": {
          "max": 1000
        },
        "overshared-export": {
          "max": 3
        },
        "scattered-use": {
          "max": 2,
          "ignore": []
        },
        "wide-interface": {
          "max": 20
        },
        "too-many-dependencies": {
          "max": 4,
          "ignore": []
        },
        "over-familiar-file": {
          "max": 2
        },
        "duplicated-join": {},
        "unrelated-statements": false,
        "dead-export": false,
        "dead-method": false,
        "overexposed-export": false,
        "overexposed-method": false,
        "unneeded-exposure": false,
        "duplicate-exposure": false,
        "undeclared-public-surface": false
      }
    },
    {
      "id": "src/ui",
      "name": "ui",
      "kind": "dir",
      "archetype": "project.ui",
      "captures": {},
      "parent": "(project)",
      "children": [],
      "files": [
        "src/ui/view.ts"
      ],
      "looseFiles": [],
      "rules": {
        "unclaimed-file": {},
        "unresolved-import": {},
        "import-outside-reach": {},
        "chain-outside-reach": {},
        "package-outside-reach": {},
        "wildcard-package": {},
        "requires-too-broad": {},
        "cross-module-reexport": {},
        "file-cycle": {
          "types": "count"
        },
        "module-cycle": {
          "types": "count"
        },
        "dead-config": {},
        "complex-function": {
          "max": 15
        },
        "unrelated-methods": {
          "maxLines": 100
        },
        "unrelated-file-parts": {
          "maxLines": 200
        },
        "oversized-module": {
          "max": 1000
        },
        "overshared-export": {
          "max": 3
        },
        "scattered-use": {
          "max": 2,
          "ignore": []
        },
        "wide-interface": {
          "max": 20
        },
        "too-many-dependencies": {
          "max": 4,
          "ignore": []
        },
        "over-familiar-file": {
          "max": 2
        },
        "duplicated-join": {},
        "unrelated-statements": false,
        "dead-export": false,
        "dead-method": false,
        "overexposed-export": false,
        "overexposed-method": false,
        "unneeded-exposure": false,
        "duplicate-exposure": false,
        "undeclared-public-surface": false
      }
    }
  ],
  "archetypes": {}
}
```
