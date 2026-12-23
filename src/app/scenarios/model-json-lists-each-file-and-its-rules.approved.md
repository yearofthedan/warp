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
      "package-outside-reach": {},
      "package-glob": {},
      "blanket-requires": {},
      "surface-overlap": {},
      "cross-module-reexport": {},
      "file-cycle": {
        "types": "count"
      },
      "module-cycle": {
        "types": "count"
      },
      "dead-config": {},
      "unused-export": {},
      "function-cohesion": {
        "maxLines": 40
      },
      "cognitive-complexity": {
        "max": 15
      },
      "class-cohesion": {
        "maxLines": 100
      },
      "file-cohesion": {
        "maxLines": 200
      },
      "module-size": {
        "max": 1000
      },
      "export-consumers": {
        "max": 3
      },
      "export-spread": {
        "max": 2,
        "ignore": []
      },
      "export-surface": {
        "max": 20
      },
      "module-dependencies": {
        "max": 4,
        "ignore": []
      },
      "over-familiar-file": {
        "max": 2
      },
      "repeated-derivation": {},
      "dead-export": false,
      "dead-method": false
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
        "package-outside-reach": {},
        "package-glob": {},
        "blanket-requires": {},
        "surface-overlap": {},
        "cross-module-reexport": {},
        "file-cycle": {
          "types": "count"
        },
        "module-cycle": {
          "types": "count"
        },
        "dead-config": {},
        "unused-export": {},
        "function-cohesion": {
          "maxLines": 40
        },
        "cognitive-complexity": {
          "max": 15
        },
        "class-cohesion": {
          "maxLines": 100
        },
        "file-cohesion": {
          "maxLines": 200
        },
        "module-size": {
          "max": 1000
        },
        "export-consumers": {
          "max": 3
        },
        "export-spread": {
          "max": 2,
          "ignore": []
        },
        "export-surface": {
          "max": 20
        },
        "module-dependencies": {
          "max": 4,
          "ignore": []
        },
        "over-familiar-file": {
          "max": 2
        },
        "repeated-derivation": {},
        "dead-export": false,
        "dead-method": false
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
        "package-outside-reach": {},
        "package-glob": {},
        "blanket-requires": {},
        "surface-overlap": {},
        "cross-module-reexport": {},
        "file-cycle": {
          "types": "count"
        },
        "module-cycle": {
          "types": "count"
        },
        "dead-config": {},
        "unused-export": {},
        "function-cohesion": {
          "maxLines": 40
        },
        "cognitive-complexity": {
          "max": 15
        },
        "class-cohesion": {
          "maxLines": 100
        },
        "file-cohesion": {
          "maxLines": 200
        },
        "module-size": {
          "max": 1000
        },
        "export-consumers": {
          "max": 3
        },
        "export-spread": {
          "max": 2,
          "ignore": []
        },
        "export-surface": {
          "max": 20
        },
        "module-dependencies": {
          "max": 4,
          "ignore": []
        },
        "over-familiar-file": {
          "max": 2
        },
        "repeated-derivation": {},
        "dead-export": false,
        "dead-method": false
      }
    }
  ],
  "archetypes": {}
}
```
