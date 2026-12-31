import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';
import { parse } from 'yaml';
import { checkModel } from '../../../app/checkModel.ts';
import { loadConfigData } from '../../../app/load.ts';
import { type Folders, resolveModel } from '../../../domain/model/resolve.ts';
import type { FileFacts } from '../../../domain/facts/facts.ts';
import { requiresTooBroad } from './rule.ts';

const paths = [
  'domain/a.ts',
  'project/a.ts',
  'shared/a.ts',
  'caps/one/one.ts',
  'caps/two/two.ts',
  'app/a.ts',
  'ui/cart/cart.ts',
  'ui/cart/shared/a.ts',
  'ui/cart/badge/badge.ts',
  'ui/cart/items/row/row.ts',
];

const folders: Folders = {
  folders: (folder) => {
    const prefix = folder === '' ? '' : `${folder}/`;
    const names = paths
      .filter((path) => path.startsWith(prefix))
      .map((path) => path.slice(prefix.length).split('/'))
      .filter((parts) => parts.length > 1)
      .map((parts) => parts[0]!);
    return [...new Set(names)].sort();
  },
  exists: (path) => paths.some((file) => file === path || file.startsWith(`${path}/`)),
};

const facts = (path: string): FileFacts => ({
  path,
  lines: 1,
  imports: [],
  externals: [],
  unresolved: [],
  members: { members: [], links: [] },
  functions: [],
  classes: [],
  chains: [],
  routes: [],
  joins: [],
  exports: [],
  mentions: [],
});

const run = (yaml: string) => {
  const data = loadConfigData(parse(yaml)).config;
  return checkModel(data, resolveModel(data, folders, paths), { files: paths.map(facts) }, [requiresTooBroad]);
};

const config = (requires: string, testRequires = 'testing', uses = '[base]') => `
project:
  ruleset: { rules: { requires-too-broad: on } }
  provides: { base: [domain, project, npm:zod] }
  modules:
    domain: { dir: domain }
    project: { dir: project }
    caps:
      dir: caps
      modules:
        one: { dir: one, archetype: capability, dependencies: ${uses}, test: { dependencies: [testing] } }
        two: { dir: two, archetype: capability, dependencies: ${uses}, test: { dependencies: [testing] } }
  test:
    provides: { testing: [shared, npm:vitest] }
    modules:
      shared: { dir: shared }
archetypes:
  capability:
    requires: ${requires}
    entry: '{name}.ts'
    test:
      requires: [${testRequires}]
      modules: { tests: { files: '*.test.ts', of: [self], dependencies: [${testRequires}] } }
`;

const nesting = (provides: string, nested: string) => `
project:
  ruleset: { rules: { requires-too-broad: on } }
  provides: { kit: [domain, project] }
  modules:
    domain: { dir: domain }
    project: { dir: project }
    ui:
      dir: ui
      modules:
        cart: { dir: cart, archetype: component, dependencies: { above: kit } }
archetypes:
  component:
    requires: above
    provides: ${provides}
    entry: '{name}.ts'
    modules:
      shared: { dir: shared, dependencies: [above] }
      ${nested}
`;

const forwards = '{ sharedAbove: [shared, above] }';
const subcomponent = "{ dir: '*', archetype: component, dependencies: { above: sharedAbove } }";
const child = `badge: { dir: badge, archetype: component, dependencies: { above: sharedAbove } }`;
const inFolder = `items: { dir: items, modules: { row: ${subcomponent} } }`;

const reported = (yaml: string) => run(yaml).map(({ details }) => (details as { group: string }).group);

describe('requires-too-broad', () => {
  it('passes an archetype that fills its own slot on itself with a group holding that slot', () => {
    assert.deepEqual(reported(nesting(forwards, child)), ['project.provides.kit']);
  });

  it('passes an archetype used inside its own folder module, with a group holding the slot it fills', () => {
    assert.deepEqual(reported(nesting(forwards, inFolder)), ['project.provides.kit']);
  });

  it('reports an archetype that fills its own slot on itself with a group leaving that slot out', () => {
    assert.deepEqual(reported(nesting('{ sharedAbove: [shared] }', child)), [
      'component.provides.sharedAbove',
      'project.provides.kit',
    ]);
  });

  const fenced = (dependencies: string, group: string) =>
    nesting(
      forwards,
      `items: { dir: items, dependencies: ${dependencies}, provides: { wider: ${group} },
        modules: { more: { dir: more }, row: { dir: row, archetype: component, dependencies: { above: wider } } } }`,
    );

  it('passes a fenced folder that takes the slot under another name and fills it with a group holding it', () => {
    assert.deepEqual(reported(fenced('{ outer: above }', '[more, outer]')), ['project.provides.kit']);
  });

  it('reports a fenced folder that binds the slot name to something else', () => {
    assert.deepEqual(reported(fenced('{ above: shared }', '[more, above]')), [
      'component.items.provides.wider',
      'project.provides.kit',
    ]);
  });

  const testNesting = (group: string) =>
    nesting(
      forwards,
      `badge: { dir: badge, archetype: component, dependencies: { above: sharedAbove }, test: { dependencies: { tools: more } } }
    test:
      requires: tools
      provides: { more: ${group} }
      modules:
        helper: { dir: helper }
        tests: { files: '*.test.ts', of: [self], dependencies: [tools] }`,
    ).replace(
      'dependencies: { above: kit } }',
      'dependencies: { above: kit }, test: { dependencies: { tools: domain } } }',
    );

  it('passes a test slot passed down with a group holding it', () => {
    assert.deepEqual(reported(testNesting('[helper, tools]')), ['project.provides.kit']);
  });

  it('reports a test slot filled on itself with a group leaving it out', () => {
    assert.deepEqual(reported(testNesting('[helper]')), ['project.provides.kit', 'component.test.provides.more']);
  });

  it('reports another archetype that fills the slot with a group holding its own slot of that name', () => {
    const wrapped = nesting(forwards, 'section: { dir: items, archetype: section, dependencies: [above] }').concat(`
  section:
    requires: above
    provides: { wider: [rows, above] }
    modules:
      rows: { dir: rows, dependencies: [above] }
      row: { dir: row, archetype: component, dependencies: { above: wider } }
`);
    assert.deepEqual(reported(wrapped), ['section.provides.wider', 'project.provides.kit']);
  });

  it('reports a self use with a group holding another of the slots, not the one it fills', () => {
    const yaml = nesting('{ sharedAbove: [shared, other] }', child)
      .replace('requires: above', 'requires: [above, other]')
      .replace('dependencies: { above: kit }', 'dependencies: { above: kit, other: domain }')
      .replace('dependencies: { above: sharedAbove }', 'dependencies: { above: sharedAbove, other: other }')
      .replace(
        'shared: { dir: shared, dependencies: [above] }',
        'shared: { dir: shared, dependencies: [above, other] }',
      );
    assert.deepEqual(reported(yaml), ['component.provides.sharedAbove', 'project.provides.kit']);
  });

  it('reports a slot its uses fill with a group as a whole, once for all the uses, with its modules and packages', () => {
    assert.deepEqual(
      run(config('[base]')).map(({ key, value, message, details }) => ({ key, value, message, details })),
      [
        {
          key: 'requires-too-broad:capability.requires->base<-project.provides.base',
          value: 3,
          message:
            'capability.requires names base, which its uses fill with the group project.provides.base as a whole: ' +
            'domain, project, npm:zod. Say what it needs instead: require [domain, project], ' +
            'and name npm:zod in the dependencies of the modules that use them.',
          details: {
            declaredIn: 'capability.requires',
            slot: 'base',
            group: 'project.provides.base',
            modules: ['domain', 'project'],
            packages: ['npm:zod'],
          },
        },
        {
          key: 'requires-too-broad:capability.test.requires->testing<-project.test.provides.testing',
          value: 2,
          message:
            'capability.test.requires names testing, which its uses fill with the group project.test.provides.testing ' +
            'as a whole: shared, npm:vitest. Say what it needs instead: require [shared], and name npm:vitest ' +
            'in the dependencies of the modules that use them.',
          details: {
            declaredIn: 'capability.test.requires',
            slot: 'testing',
            group: 'project.test.provides.testing',
            modules: ['shared'],
            packages: ['npm:vitest'],
          },
        },
      ],
    );
  });

  it('passes slots that a group named on the use spreads into by its entries', () => {
    const yaml = config('[domain, project]', 'shared').replace(
      'dependencies: [shared] } }\n',
      'dependencies: [shared, npm:vitest] } }\n',
    );
    assert.deepEqual(run(yaml), []);
  });

  it('passes a group named on a use whose entries fill no slot', () => {
    const yaml = config('[domain]', 'shared', '[domain, extras]')
      .replace('provides: { base: [domain, project, npm:zod] }', 'provides: { extras: [project, npm:zod] }')
      .replace('dependencies: [shared] } }\n', 'dependencies: [shared, npm:vitest] } }\n');
    assert.deepEqual(run(yaml), []);
  });

  it('passes a module that names a group in its own dependencies', () => {
    const yaml = `
project:
  ruleset: { rules: { requires-too-broad: on } }
  provides: { base: [domain, project] }
  modules:
    domain: { dir: domain }
    project: { dir: project }
    app: { dir: app, dependencies: [base] }
    caps: { dir: caps, dependencies: [base], modules: { one: { dir: one, dependencies: [base] } } }
`;
    assert.deepEqual(run(yaml), []);
  });

  it('passes when every use turns the rule off', () => {
    const yaml = config('[base]').replaceAll(
      'archetype: capability, dependencies: [base],',
      'archetype: capability, dependencies: [base], ruleset: { rules: { requires-too-broad: off } },',
    );
    assert.deepEqual(run(yaml), []);
  });
});
