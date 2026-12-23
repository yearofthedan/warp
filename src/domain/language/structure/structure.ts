import { type Boundary, type Group, type PendingRef, projectName, type Scope } from '../names/scope.ts';
import { bindings, type Bound, references } from '../names/references.ts';
import type { State } from './state.ts';
import {
  archetypeKeys,
  checkKeys,
  description,
  dirPaths,
  inherited,
  marker,
  moduleKeys,
  nameProblem,
  publicly,
  record,
  projectKeys,
  projectTestKeys,
  strings,
  testBlock,
  testModuleKeys,
} from './fields.ts';
import { declareGroups, groupData } from './groups.ts';
import { passedNames, passes } from './passed.ts';
import { exposes, testSurfaces } from './exposes.ts';
import { filesModule, inputsOf, instance, rulesetsAt, testFiles, tests } from './modules.ts';
import type { ArchetypeData, DirModuleData, ModuleData } from '../../config/data.ts';
import { type Fail, isName, isRecord } from '../shared/shared.ts';
import type { ParseRuleset } from '../names/ruleset.ts';

export interface Structure {
  root: string;
  archetypes: Record<string, ArchetypeData>;
  pending: PendingRef[];
}

interface Fence {
  own: Bound;
  tests: Bound;
}

interface Options {
  keys: readonly string[];
  kinds: ReadonlyMap<string, string>;
  parent?: Scope;
  test?: boolean;
  fence?: Fence;
}

export const parseStructure = (
  { project, archetypes }: Record<string, unknown>,
  fail: Fail,
  ruleset: ParseRuleset,
): Structure => {
  const defs = archetypes === undefined ? {} : isRecord(archetypes) ? archetypes : {};
  if (archetypes !== undefined && !isRecord(archetypes)) fail('archetypes: expected archetypes by name');
  const passed = new Set([project, ...Object.values(defs)].flatMap(passedNames));
  const state: State = { passed, defs: { ...defs }, archetypes: {}, pending: [], fail, ruleset };
  if (Object.hasOwn(defs, projectName))
    fail(`archetypes.${projectName}: project is the name of the top-level key; give the archetype another name`);
  const kinds = new Map(Object.keys(defs).map((name) => [name, name]));
  for (const [name, def] of Object.entries(defs)) {
    if (!isName(name) || name.includes('.')) fail(`archetypes: a name has no dots, not '${name}'`);
    archetype(state, name, record(state, `archetypes.${name}`, def), { keys: archetypeKeys, kinds });
  }
  if (!isRecord(project)) fail('project: expected a mapping, project: { modules: ... }');
  archetype(state, projectName, isRecord(project) ? project : {}, { keys: projectKeys, kinds });
  return { root: projectName, archetypes: state.archetypes, pending: state.pending };
};

const archetype = (state: State, name: string, def: Record<string, unknown>, options: Options) => {
  const where = options.parent ? `${options.parent.archetype}.${name.slice(name.lastIndexOf('.') + 1)}` : name;
  const test = header(state, where, def, options);
  const { modules, testModules } = moduleDefs(state, where, def, test);
  const data = options.parent
    ? inlineData(state, options.parent, where, test, options.fence)
    : namedData(state, name, def, test);
  if (options.test) data.test = true;
  const kinds = scopedKinds(state, where, def.archetypes, options.kinds);
  const above = options.test ? [] : inheritedNames(state, name, data, options);
  const names = [...Object.keys(modules), ...Object.keys(testModules), ...above];
  const passedDown = new Set([...above, ...Object.keys(testModules).filter((at) => passes(testModules[at]))]);
  const scope = scopeOf(name, data, { names: new Set(names), inherited: passedDown }, kinds.all, options);
  declareGroups(state, scope, where, scope.groups, def.provides, test.provides, options);
  if (scope.groups.size > 0) data.groups = [...scope.groups.values()].map(groupData);
  Object.assign(data, rulesetsAt(state, scope, where, def.ruleset, test.ruleset));
  state.archetypes[name] = data;
  for (const [key, raw] of kinds.own)
    archetype(state, key, record(state, key, raw), { keys: archetypeKeys, kinds: kinds.all });
  const build = options.test ? testModule : productionModule;
  for (const [module, raw] of Object.entries(modules)) data.modules.push(...build(state, scope, module, raw));
  for (const [module, raw] of Object.entries(testModules)) data.modules.push(...testModule(state, scope, module, raw));
  const exposed = exposes(state, scope, `${where}.exposes`, def.exposes, def.entry, true, options.test === true);
  if (exposed) data.exposes = exposed;
  Object.assign(data, testSurfaces(state, scope, where, test, options.test === true));
};

const inheritedNames = (state: State, name: string, data: ArchetypeData, { parent }: Options): string[] => {
  if (parent) return [...parent.inherited];
  if (name === projectName) return [];
  const inputs = [...data.requires, ...(data.testRequires ?? [])];
  return [...state.passed].filter((passed) => !inputs.includes(passed));
};

const header = (
  state: State,
  where: string,
  def: Record<string, unknown>,
  options: Options,
): Record<string, unknown> => {
  if (!options.parent) checkKeys(state, where, def, options.keys);
  if (options.keys === projectKeys) return testBlock(state, where, def.test, projectTestKeys);
  const test = testBlock(state, where, def.test);
  if (!options.parent && test.dependencies !== undefined)
    state.fail(`${where}.test.dependencies: fills an archetype's test.requires, where a module uses one`);
  return test;
};

const moduleDefs = (
  state: State,
  where: string,
  def: Record<string, unknown>,
  test: Record<string, unknown>,
): { modules: Record<string, unknown>; testModules: Record<string, unknown> } => {
  const modules = def.modules === undefined ? {} : record(state, `${where}.modules`, def.modules);
  const testModules = test.modules === undefined ? {} : record(state, `${where}.test.modules`, test.modules);
  for (const both of Object.keys(testModules).filter((module) => Object.hasOwn(modules, module)))
    state.fail(
      `${where}.test.modules.${both}: ${where} has a module called ${both} already; give one of them another name`,
    );
  return { modules, testModules };
};

const scopeOf = (
  name: string,
  data: ArchetypeData,
  names: Pick<Scope, 'names' | 'inherited'>,
  kinds: ReadonlyMap<string, string>,
  { parent, fence, test }: Options,
): Scope => {
  const inherits = parent && !fence ? parent : undefined;
  return {
    archetype: name,
    ...names,
    groups: new Map<string, Group>(),
    ...(inherits ? { parent: inherits } : {}),
    inputs: inherits?.inputs ?? new Set(data.requires),
    testInputs: inherits?.testInputs ?? new Set(data.testRequires),
    boundary: inherits?.boundary ?? boundaryOf(name, fence, test === true),
    kinds,
  };
};

const boundaryOf = (name: string, fence: Fence | undefined, test: boolean): Boundary => {
  const packages = (bound: Bound | undefined) =>
    (bound?.using ?? []).flatMap((ref) => (ref.kind === 'package' ? [ref.pattern] : []));
  return {
    name,
    fence: fence !== undefined,
    testKey: test ? 'dependencies' : 'test.dependencies',
    packages: packages(fence?.own),
    testPackages: packages(fence?.tests),
  };
};

const scopedKinds = (
  state: State,
  where: string,
  value: unknown,
  outer: ReadonlyMap<string, string>,
): { all: ReadonlyMap<string, string>; own: [string, unknown][] } => {
  if (value === undefined) return { all: outer, own: [] };
  const all = new Map(outer);
  const own: [string, unknown][] = [];
  for (const [name, def] of Object.entries(record(state, `${where}.archetypes`, value))) {
    const key = `${where}.archetypes.${name}`;
    if (nameProblem(name)) state.fail(`${key}: an archetype's name has no dots, not '${name}'`);
    else if (outer.has(name))
      state.fail(`${key}: ${outer.get(name)} is called ${name} already, and is in scope here; give one another name`);
    else {
      all.set(name, key);
      state.defs[key] = def;
      own.push([key, def]);
    }
  }
  return { all, own };
};

const namedData = (
  state: State,
  name: string,
  def: Record<string, unknown>,
  test: Record<string, unknown>,
): ArchetypeData => {
  const testRequires = strings(state, `${name}.test.requires`, test.requires);
  return {
    name,
    ...description(state, name, def.description),
    ...publicly(state, name, def.public),
    requires: strings(state, `${name}.requires`, def.requires),
    ...(testRequires.length > 0 ? { testRequires } : {}),
    ...marker(state, name, def.marker),
    modules: [],
  };
};

const inlineData = (
  state: State,
  parent: Scope,
  where: string,
  test: Record<string, unknown>,
  fence: Fence | undefined,
): ArchetypeData => {
  if (test.requires !== undefined)
    state.fail(`${where}.test.requires: only an archetype requires; a module names what it reaches in dependencies`);
  const testRequires = Object.keys(fence?.tests.bound ?? {});
  return {
    name: where,
    inline: true,
    parent: parent.archetype,
    ...(fence ? { fence: true as const } : {}),
    requires: Object.keys(fence?.own.bound ?? {}),
    ...(testRequires.length > 0 ? { testRequires } : {}),
    modules: [],
  };
};

const productionModule = (state: State, scope: Scope, name: string, raw: unknown): ModuleData[] => {
  const where = `${scope.archetype}.${name}`;
  const def = record(state, where, raw);
  if (nameProblem(name)) state.fail(`${where}: a module's name has no dots, not '${name}'`);
  if (name === 'self')
    state.fail(`${where}: self names the module that declares tests in of; give this module another name`);
  checkKeys(state, where, def, moduleKeys);
  const inner: Scope = { ...scope, own: name };
  if (def.archetype !== undefined) return [instance(state, inner, name, def, false)];
  if (def.dir !== undefined && def.files !== undefined) state.fail(`${where}: a module has dir or files, not both`);
  if (def.dir !== undefined) return [inlineDir(state, inner, name, def, false)];
  if (def.files === undefined) {
    state.fail(`${where}: expected dir, files or an archetype`);
    return [];
  }
  return filesModule(state, inner, name, def);
};

const testModule = (state: State, scope: Scope, name: string, raw: unknown): ModuleData[] => {
  const where = `${scope.archetype}.${name}`;
  const def = record(state, where, raw);
  if (nameProblem(name)) state.fail(`${where}: a module's name has no dots, not '${name}'`);
  if (name === 'self')
    state.fail(`${where}: self names the module that declares tests in of; give this module another name`);
  checkKeys(state, where, def, testModuleKeys);
  const passing = inherited(state, where, def);
  const inner: Scope = { ...scope, own: name, ...(passes(def) ? { passes: true as const } : {}) };
  const { own: _, ...opening } = inner;
  const of = tests(state, opening, where, def.of);
  const opened = of === undefined ? {} : { of };
  if (def.archetype !== undefined) return [{ ...instance(state, inner, name, def, true), ...opened }];
  if (def.dir !== undefined && def.files !== undefined) state.fail(`${where}: a module has dir or files, not both`);
  if (def.dir !== undefined) return [{ ...inlineDir(state, inner, name, def, true), ...opened }];
  return [{ ...testFiles(state, inner, name, def), ...passing, ...opened }];
};

const inlineDir = (
  state: State,
  scope: Scope,
  name: string,
  def: Record<string, unknown>,
  test: boolean,
): DirModuleData => {
  const where = `${scope.archetype}.${name}`;
  const fenced = def.modules !== undefined && def.dependencies !== undefined;
  const testDependencies = isRecord(def.test) ? def.test.dependencies : undefined;
  if (testDependencies !== undefined && !fenced)
    state.fail(
      `${where}.test.dependencies: adds to the fence that dependencies draws around a module's modules; ${where} has no fence`,
    );
  const fence: Fence | undefined = fenced
    ? {
        own: bindings(state, scope, `${where}.dependencies`, def.dependencies, test),
        tests: bindings(state, scope, `${where}.test.dependencies`, testDependencies, true),
      }
    : undefined;
  archetype(state, where, def, {
    keys: moduleKeys,
    parent: scope,
    test,
    kinds: scope.kinds,
    ...(fence ? { fence } : {}),
  });
  return {
    kind: 'dir',
    name,
    paths: dirPaths(state, `${where}.dir`, def.dir),
    archetype: where,
    ...(test ? { test: true as const } : {}),
    using: fence ? fence.own.using : references(state, scope, `${where}.dependencies`, def.dependencies, test),
    ...(fence ? inputsOf(fence.own.bound, 'inputs', 'groupInputs') : {}),
    ...(fence ? inputsOf(fence.tests.bound, 'testInputs', 'testGroupInputs') : {}),
    ...publicly(state, where, def.public),
    ...description(state, where, def.description),
  };
};
