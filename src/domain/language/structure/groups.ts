import type { Group, Scope } from '../names/scope.ts';
import { checkFenced, resolveName } from '../names/resolve.ts';
import { entries } from '../names/references.ts';
import type { State } from './state.ts';
import { nameProblem } from './fields.ts';
import type { GroupData, RefData } from '../../config/data.ts';
import { isRecord } from '../shared/shared.ts';

export const declareGroups = (
  state: State,
  scope: Scope,
  where: string,
  groups: Map<string, Group>,
  production: unknown,
  test: unknown,
  options: { test?: boolean },
) => {
  for (const [key, value, tests] of [
    [`${where}.provides`, production, false],
    [`${where}.test.provides`, test, true],
  ] as const) {
    if (options.test && value !== undefined) state.fail(`${key}: ${where} is test code; give its modules dependencies`);
    else groupsOf(state, scope, key, value, tests, groups);
  }
};

export const groupData = ({ at, refs, test }: Group): GroupData => ({ at, refs, ...(test ? { test: true } : {}) });

const groupsOf = (
  state: State,
  scope: Scope,
  where: string,
  value: unknown,
  test: boolean,
  groups: Map<string, Group>,
) => {
  if (value === undefined) return;
  if (!isRecord(value)) {
    state.fail(`${where}: expected named groups, such as { base: [domain, project] }`);
    return;
  }
  for (const [name, entries] of Object.entries(value)) {
    const at = `${where}.${name}`;
    if (nameProblem(name)) state.fail(`${at}: a group's name has no dots, not '${name}'`);
    else if (scope.names.has(name))
      state.fail(`${at}: ${scope.archetype} has a module called ${name}; give the group another name`);
    else if (groups.has(name)) state.fail(`${at}: ${scope.archetype} has a group called ${name} already`);
    if ([entries ?? []].flat().length === 0)
      state.fail(`${at}: expected the names the group holds, such as [domain, npm:zod]`);
    const refs = groupEntries(state, scope, at, entries ?? [], test);
    groups.set(name, {
      name,
      at,
      refs: refs.map(([key, ref], index) => ({ ...ref, group: { at, index, key } })),
      test,
    });
  }
};

const groupEntries = (state: State, scope: Scope, where: string, value: unknown, test: boolean): [string, RefData][] =>
  entries(state, where, value).flatMap(([key, entry]): [string, RefData][] => {
    const resolved = resolveName(state, scope, entry, test, where);
    if (resolved?.kind !== 'group') {
      if (resolved) checkFenced(state, scope, resolved, test, where, entry);
      return resolved ? [[key, resolved]] : [];
    }
    state.fail(`${where}: '${entry}': ${entry} is a group; a group holds modules and packages, not another group`);
    return [];
  });
