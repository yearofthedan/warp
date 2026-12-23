import type { Scope } from '../names/scope.ts';
import { moduleOrPackage } from '../names/resolve.ts';
import { entries } from '../names/references.ts';
import type { State } from './state.ts';
import { patterns } from './fields.ts';
import type { ArchetypeData, ExposesData, RefData } from '../../config/data.ts';
import { isRecord } from '../shared/shared.ts';

export const exposes = (
  state: State,
  scope: Scope,
  where: string,
  value: unknown,
  entry: unknown,
  surfacesAllowed: boolean,
  tests: boolean,
): ExposesData | undefined => {
  if (entry !== undefined) {
    if (value !== undefined) state.fail(`${where}: an entry is the module's whole surface; give it entry or exposes`);
    return { kind: 'files', patterns: patterns(state, where.replace(/exposes$/, 'entry'), entry), entry: true };
  }
  if (value === undefined) return undefined;
  if (value === 'all') return { kind: 'all' };
  if (isRecord(value) && Object.keys(value).length === 1 && value.files !== undefined)
    return { kind: 'files', patterns: patterns(state, `${where}.files`, value.files) };
  if (Array.isArray(value) && value.length === 0) return { kind: 'none' };
  if (Array.isArray(value) && surfacesAllowed)
    return { kind: 'surfaces', surfaces: surfaces(state, scope, where, value, tests) };
  state.fail(
    `${where}: expected all, ${surfacesAllowed ? 'a list of its modules, ' : ''}{ files: [...] }, or [] for nothing`,
  );
  return undefined;
};

const surfaceKey = (entry: string): string => entry.slice(entry.lastIndexOf('.') + 1);

const surfaces = (
  state: State,
  scope: Scope,
  where: string,
  value: unknown,
  tests: boolean,
): Record<string, RefData[]> => {
  if (!Array.isArray(value)) {
    state.fail(`${where}: expected a list of its modules, such as [render] or [ui.dsl]`);
    return {};
  }
  const own: Scope = {
    archetype: scope.archetype,
    names: scope.names,
    groups: new Map(),
    inputs: new Set(),
    testInputs: new Set(),
    boundary: scope.boundary,
    kinds: scope.kinds,
    inherited: scope.inherited,
  };
  const result: Record<string, RefData[]> = {};
  for (const [key, entry] of entries(state, where, value, surfaceKey)) {
    if (Object.hasOwn(result, key)) state.fail(`${where}: offers '${key}' twice; rename the module at its source`);
    const ref = moduleOrPackage(state, own, entry, tests, where);
    if (ref?.kind === 'package') state.fail(`${where}: '${entry}': exposes names the module's own modules`);
    else if (ref) {
      state.pending.at(-1)!.surface = true;
      result[key] = [ref];
    }
  }
  return result;
};

export const testSurfaces = (
  state: State,
  scope: Scope,
  where: string,
  test: Record<string, unknown>,
  isTest: boolean,
): Pick<ArchetypeData, 'testExposes'> => {
  const data: Pick<ArchetypeData, 'testExposes'> = {};
  if (test.exposes !== undefined) {
    if (isTest) state.fail(`${where}.test.exposes: ${where} is test code; what it exposes is for tests already`);
    else data.testExposes = surfaces(state, scope, `${where}.test.exposes`, test.exposes, true);
  }
  return data;
};
