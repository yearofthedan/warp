import type {
  ArchetypeData,
  DirModuleData,
  ExposesData,
  FilesModuleData,
  GroupData,
  ModuleData,
  OfData,
  PackageRefData,
  RefData,
  TestModuleData,
} from '../config/data.ts';
import { type Fail, isName, isRecord, list } from './shared.ts';
import { show } from '../config/text.ts';
import type { ParseRuleset } from './rulesets.ts';

export interface PendingRef {
  ref: RefData;
  where: string;
  archetype: string;
  tests: boolean;
  surface?: true;
  opens?: string[];
}

export interface Structure {
  root: string;
  archetypes: Record<string, ArchetypeData>;
  pending: PendingRef[];
}

interface Group {
  name: string;
  at: string;
  refs: RefData[];
  test: boolean;
}

interface Boundary {
  name: string;
  fence: boolean;
  testKey: 'dependencies' | 'test.dependencies';
  packages: readonly string[];
  testPackages: readonly string[];
}

interface Scope {
  archetype: string;
  names: ReadonlySet<string>;
  groups: Map<string, Group>;
  parent?: Scope;
  inputs: ReadonlySet<string>;
  testInputs: ReadonlySet<string>;
  boundary: Boundary;
  kinds: ReadonlyMap<string, string>;
  own?: string;
}

interface Fence {
  own: Bound;
  tests: Bound;
}

interface Bound {
  bound: Record<string, Resolved>;
  using: RefData[];
}

interface GroupUse {
  kind: 'group';
  group: Group;
  refs: RefData[];
}

type Resolved = RefData | GroupUse;

interface State {
  defs: Record<string, unknown>;
  archetypes: Record<string, ArchetypeData>;
  pending: PendingRef[];
  fail: Fail;
  ruleset: ParseRuleset;
}

export const rootName = 'root';

const moduleKeys = [
  'description',
  'dir',
  'files',
  'entry',
  'archetype',
  'dependencies',
  'exposes',
  'modules',
  'provides',
  'archetypes',
  'test',
  'ruleset',
];
const archetypeKeys = [
  'description',
  'marker',
  'requires',
  'entry',
  'exposes',
  'provides',
  'archetypes',
  'modules',
  'test',
  'ruleset',
];
const rootKeys = ['description', 'provides', 'modules', 'test', 'ruleset'];
const testKeys = ['requires', 'dependencies', 'provides', 'exposes', 'modules', 'ruleset'];
const kindOf = new Map<readonly string[], string>([
  [archetypeKeys, 'an archetype'],
  [rootKeys, 'the root'],
  [testKeys, 'a test block'],
]);
const testModuleKeys = [
  'description',
  'dir',
  'files',
  'archetype',
  'of',
  'dependencies',
  'exposes',
  'modules',
  'ruleset',
];

export const parseStructure = (root: unknown, archetypes: unknown, fail: Fail, ruleset: ParseRuleset): Structure => {
  const defs = archetypes === undefined ? {} : isRecord(archetypes) ? archetypes : {};
  if (archetypes !== undefined && !isRecord(archetypes)) fail('archetypes: expected archetypes by name');
  const state: State = { defs: { ...defs }, archetypes: {}, pending: [], fail, ruleset };
  if (Object.hasOwn(defs, rootName))
    fail(`archetypes.${rootName}: root is the repository; name the archetype otherwise`);
  const kinds = new Map(Object.keys(defs).map((name) => [name, name]));
  for (const [name, def] of Object.entries(defs)) {
    if (!isName(name) || name.includes('.')) fail(`archetypes: a name has no dots, not '${name}'`);
    archetype(state, name, record(state, `archetypes.${name}`, def), { keys: archetypeKeys, kinds });
  }
  if (!isRecord(root)) fail('root: expected the repository, root: { modules: ... }');
  else archetype(state, rootName, root, { keys: rootKeys, kinds });
  return { root: rootName, archetypes: state.archetypes, pending: state.pending };
};

const record = (state: State, where: string, value: unknown): Record<string, unknown> => {
  if (isRecord(value)) return value;
  state.fail(`${where}: expected a mapping`);
  return {};
};

const checkKeys = (state: State, where: string, def: Record<string, unknown>, keys: readonly string[]) => {
  for (const key of Object.keys(def).filter((key) => !keys.includes(key)))
    state.fail(`${where}: unknown key ${key}; ${kindOf.get(keys) ?? 'a module'} takes ${keys.join(', ')}`);
};

const strings = (state: State, where: string, value: unknown): string[] => {
  if (value === undefined) return [];
  const items = Array.isArray(value) ? value : [value];
  if (!items.every(isName)) state.fail(`${where}: expected a name or a list of names`);
  return items.filter(isName);
};

const description = (state: State, where: string, value: unknown): { description?: string } => {
  if (value === undefined) return {};
  if (typeof value !== 'string') state.fail(`${where}.description: expected a string`);
  return typeof value === 'string' ? { description: value } : {};
};

interface Options {
  keys: readonly string[];
  kinds: ReadonlyMap<string, string>;
  parent?: Scope;
  test?: boolean;
  fence?: Fence;
}

const archetype = (state: State, name: string, def: Record<string, unknown>, options: Options): ArchetypeData => {
  const where = options.parent ? `${options.parent.archetype}.${name.slice(name.lastIndexOf('.') + 1)}` : name;
  const test = header(state, where, def, options);
  const { modules, testModules } = moduleDefs(state, where, def, test);
  const data = options.parent
    ? inlineData(state, options.parent, where, test, options.fence)
    : namedData(state, name, def, test);
  if (options.test) data.test = true;
  const kinds = scopedKinds(state, where, def.archetypes, options.kinds);
  const scope = scopeOf(name, data, [...Object.keys(modules), ...Object.keys(testModules)], kinds.all, options);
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
  return data;
};

const header = (
  state: State,
  where: string,
  def: Record<string, unknown>,
  options: Options,
): Record<string, unknown> => {
  if (!options.parent) checkKeys(state, where, def, options.keys);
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
  names: readonly string[],
  kinds: ReadonlyMap<string, string>,
  { parent, fence, test }: Options,
): Scope => {
  const inherits = parent && !fence ? parent : undefined;
  return {
    archetype: name,
    names: new Set(names),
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

const declareGroups = (
  state: State,
  scope: Scope,
  where: string,
  groups: Map<string, Group>,
  production: unknown,
  test: unknown,
  options: Options,
) => {
  for (const [key, value, tests] of [
    [`${where}.provides`, production, false],
    [`${where}.test.provides`, test, true],
  ] as const) {
    if (options.test && value !== undefined) state.fail(`${key}: ${where} is test code; give its modules dependencies`);
    else groupsOf(state, scope, key, value, tests, groups);
  }
};

const groupData = ({ at, refs, test }: Group): GroupData => ({ at, refs, ...(test ? { test: true } : {}) });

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

const rulesetsAt = (
  state: State,
  scope: Scope,
  where: string,
  ruleset: unknown,
  testRuleset: unknown,
): Pick<ArchetypeData, 'ruleset' | 'testRuleset'> => {
  const names = (entry: string, at: string) => moduleOrPackage(state, scope, entry, false, at);
  const own = state.ruleset(ruleset, `${where}.ruleset`, names);
  const tests = state.ruleset(testRuleset, `${where}.test.ruleset`, names);
  return { ...(own ? { ruleset: own } : {}), ...(tests ? { testRuleset: tests } : {}) };
};

const testBlock = (state: State, where: string, value: unknown): Record<string, unknown> => {
  if (value === undefined) return {};
  if (!isRecord(value)) {
    state.fail(`${where}.test: expected a test block`);
    return {};
  }
  for (const key of Object.keys(value).filter((key) => !testKeys.includes(key)))
    state.fail(`${where}.test: unknown key ${key}; a test block takes ${testKeys.join(', ')}`);
  return value;
};

const marker = (state: State, where: string, value: unknown): Pick<ArchetypeData, 'identify'> => {
  if (value === undefined) return {};
  if (isName(value)) return { identify: { marker: value } };
  state.fail(`${where}.marker: expected a file pattern, such as '{name}.dom.ts'`);
  return {};
};

const testSurfaces = (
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

const nameProblem = (name: string): boolean => !isName(name) || name.includes('.');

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
  const inner: Scope = { ...scope, own: name };
  const of = tests(state, scope, where, def.of);
  const opened = of === undefined ? {} : { of };
  if (def.archetype !== undefined) return [{ ...instance(state, inner, name, def, true), ...opened }];
  if (def.dir !== undefined && def.files !== undefined) state.fail(`${where}: a module has dir or files, not both`);
  if (def.dir !== undefined) return [{ ...inlineDir(state, inner, name, def, true), ...opened }];
  return [{ ...testFiles(state, inner, name, def), ...opened }];
};

const tests = (state: State, scope: Scope, where: string, value: unknown): OfData[] | undefined => {
  if (value === undefined) return undefined;
  return strings(state, `${where}.of`, value).flatMap((entry): OfData[] => {
    if (entry === 'self') return [{ kind: 'self' }];
    const [head, ...rest] = entry.split('.');
    const top = head === 'top';
    const [first, ...path] = top ? rest : [head!, ...rest];
    if (first === undefined || packageOf(entry) || ![first, ...path].every(isName)) {
      state.fail(`${where}.of: '${entry}': of opens self or a module, named as in dependencies or by its dotted path`);
      return [];
    }
    const ref = moduleOrPackage(state, scope, top ? `top.${first}` : first, true, `${where}.of`);
    if (!ref) return [];
    state.pending.at(-1)!.opens = path;
    return [{ kind: 'module', ref, path }];
  });
};

const testFiles = (state: State, scope: Scope, name: string, def: Record<string, unknown>): TestModuleData => {
  const where = `${scope.archetype}.${name}`;
  if (def.modules !== undefined) state.fail(`${where}: a files module has no modules; use dir for a folder of them`);
  const exposed = exposes(state, scope, `${where}.exposes`, def.exposes, undefined, false, true);
  return {
    kind: 'test',
    name,
    patterns: patterns(state, `${where}.files`, def.files),
    using: references(state, scope, `${where}.dependencies`, def.dependencies, true),
    ...(exposed && exposed.kind !== 'surfaces' ? { exposes: exposed } : {}),
    ...rulesetsAt(state, scope, where, def.ruleset, undefined),
    ...description(state, where, def.description),
  };
};

const patterns = (state: State, where: string, value: unknown): string[] => {
  const found = strings(state, where, value);
  if (found.length === 0) state.fail(`${where}: expected a file pattern or a list of them`);
  return found;
};

const dirPaths = (state: State, where: string, value: unknown): string[] =>
  patterns(state, where, value).map((path) => {
    const segments = path.split('/');
    if (segments.some((segment) => segment === '' || segment === '.' || segment === '..' || segment === '**'))
      state.fail(`${where}: a dir is folder names or '*', a whole segment each, not '${path}'`);
    if (segments.filter((segment) => segment === '*').length > 1)
      state.fail(`${where}: one '*' per dir, which names each instance {name}; '${path}' has more`);
    return segments.map((segment) => (segment === '*' ? '{name}' : segment)).join('/');
  });

const instance = (
  state: State,
  scope: Scope,
  name: string,
  def: Record<string, unknown>,
  test: boolean,
): DirModuleData => {
  const where = `${scope.archetype}.${name}`;
  const written = String(def.archetype);
  const key = scope.kinds.get(written);
  if (key === undefined)
    state.fail(
      `${where}.archetype: no archetype called ${written} here; in scope: ${list([...scope.kinds.keys()].sort(), 'none')}`,
    );
  const named = key ?? written;
  if (def.dir === undefined) state.fail(`${where}: an archetype makes a folder module; give it a dir`);
  for (const field of ['files', 'entry', 'exposes', 'modules', 'archetypes'].filter((at) => def[at] !== undefined))
    state.fail(`${where}.${field}: ${named} defines what is inside; declare ${field} there`);
  const raw = key !== undefined && isRecord(state.defs[key]) ? state.defs[key] : {};
  const slots = { archetype: named, requires: requiresOf(raw.requires) };
  const own = bindings(state, scope, `${where}.dependencies`, def.dependencies, test, slots);
  const testBlock = isRecord(def.test) ? def.test : {};
  for (const field of Object.keys(testBlock).filter((at) => at !== 'dependencies' && at !== 'ruleset'))
    state.fail(`${where}.test.${field}: ${named} defines its test code; declare ${field} there`);
  const testSlots = { archetype: named, requires: requiresOf(isRecord(raw.test) ? raw.test.requires : undefined) };
  const tests = bindings(state, scope, `${where}.test.dependencies`, testBlock.dependencies, true, testSlots);
  return {
    kind: 'dir',
    name,
    paths: def.dir === undefined ? [] : dirPaths(state, `${where}.dir`, def.dir),
    archetype: named,
    ...(test ? { test: true as const } : {}),
    using: own.using,
    ...inputsOf(own.bound, 'inputs', 'groupInputs'),
    ...inputsOf(tests.bound, 'testInputs', 'testGroupInputs'),
    ...rulesetsAt(state, scope, where, def.ruleset, testBlock.ruleset),
    ...description(state, where, def.description),
  };
};

const requiresOf = (value: unknown): string[] => [value ?? []].flat().filter(isName);

const refsOf = (resolved: Resolved): RefData[] => (resolved.kind === 'group' ? resolved.refs : [resolved]);

const inputsOf = <Single extends string, Many extends string>(
  bound: Record<string, Resolved>,
  single: Single,
  many: Many,
): Partial<Record<Single, Record<string, RefData>> & Record<Many, Record<string, RefData[]>>> => {
  const singles = Object.entries(bound).filter((entry): entry is [string, RefData] => entry[1].kind !== 'group');
  const groups = Object.entries(bound).flatMap(([name, resolved]): [string, RefData[]][] =>
    resolved.kind === 'group' ? [[name, resolved.refs]] : [],
  );
  return {
    ...(singles.length > 0 ? { [single]: Object.fromEntries(singles) } : {}),
    ...(groups.length > 0 ? { [many]: Object.fromEntries(groups) } : {}),
  } as Partial<Record<Single, Record<string, RefData>> & Record<Many, Record<string, RefData[]>>>;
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
    ...description(state, where, def.description),
  };
};

const filesModule = (state: State, scope: Scope, name: string, def: Record<string, unknown>): ModuleData[] => {
  const where = `${scope.archetype}.${name}`;
  for (const key of ['modules', 'entry'].filter((key) => def[key] !== undefined))
    state.fail(`${where}.${key}: a files module has no modules; use dir for a folder of them`);
  const exposed = exposes(state, scope, `${where}.exposes`, def.exposes, undefined, false, false);
  if (def.test !== undefined)
    state.fail(
      `${where}.test: a files module shares ${scope.archetype}'s folder, so ${scope.archetype} declares its tests: move them to ${scope.archetype}.test.modules with of: [${name}]`,
    );
  const module: FilesModuleData = {
    kind: 'files',
    name,
    patterns: patterns(state, `${where}.files`, def.files),
    using: references(state, scope, `${where}.dependencies`, def.dependencies, false),
    ...(exposed && exposed.kind !== 'surfaces' ? { exposes: exposed } : {}),
    ...rulesetsAt(state, scope, where, def.ruleset, undefined),
    ...description(state, where, def.description),
  };
  return [module];
};

const entries = (
  state: State,
  where: string,
  value: unknown,
  keyOf: (entry: string) => string = (entry) => entry,
): [string, string][] => {
  if (value === undefined) return [];
  if (Array.isArray(value)) {
    if (!value.every(isName)) state.fail(`${where}: expected names, such as [domain, ports.projectStore, npm:x]`);
    return value.filter(isName).map((entry) => [keyOf(entry), entry]);
  }
  if (isRecord(value)) {
    const found = Object.entries(value).filter((entry): entry is [string, string] => isName(entry[1]));
    if (found.length !== Object.keys(value).length) state.fail(`${where}: expected a name for each key`);
    return found;
  }
  state.fail(`${where}: expected a list of names, or a map from name to name`);
  return [];
};

const surfaceKey = (entry: string): string => entry.slice(entry.lastIndexOf('.') + 1);

const references = (state: State, scope: Scope, where: string, value: unknown, tests: boolean): RefData[] =>
  entries(state, where, value).flatMap(([, entry]) => {
    const ref = resolveName(state, scope, entry, tests, where);
    if (ref) checkFenced(state, scope, ref, tests, where, entry);
    return ref ? refsOf(ref) : [];
  });

interface Slots {
  archetype: string;
  requires: readonly string[];
}

const bindings = (state: State, scope: Scope, where: string, value: unknown, tests: boolean, slots?: Slots): Bound => {
  const bound: Record<string, Resolved> = {};
  const given: [string, string, Resolved][] = [];
  for (const [key, entry] of entries(state, where, value)) {
    if (Object.hasOwn(bound, key)) state.fail(`${where}: two entries are named ${key}; rename one with a map`);
    const ref = resolveName(state, scope, entry, tests, where);
    if (!ref) continue;
    checkFenced(state, scope, ref, tests, where, entry);
    bound[key] = ref;
    given.push([key, entry, ref]);
  }
  if (slots) fill(state, where, slots, bound, given);
  return { bound, using: given.flatMap(([, , ref]) => refsOf(ref)) };
};

const targetOf = (resolved: Resolved): string =>
  resolved.kind === 'group'
    ? resolved.group.at
    : `${show(resolved)}@${resolved.kind === 'module' ? (resolved.up ?? 0) : 0}`;

const fill = (
  state: State,
  where: string,
  { archetype, requires }: Slots,
  bound: Record<string, Resolved>,
  given: readonly [string, string, Resolved][],
) => {
  for (const [key, entry, ref] of given) {
    const members = ref.kind === 'group' && !requires.includes(key) ? ref.refs : [];
    const filling = members.filter((member) => requires.includes(member.group!.key));
    for (const member of filling) {
      const slot = member.group!.key;
      const before = bound[slot];
      if (before === undefined) bound[slot] = member;
      else if (targetOf(before) !== targetOf(member))
        state.fail(
          `${where}: ${slot} is filled by ${describeFill(before)} and by ${show(member)} in ${member.group!.at}; keep one`,
        );
    }
    if (key !== entry && !requires.includes(key) && filling.length === 0)
      state.fail(
        `${where}.${key}: ${archetype} has no slot ${key}; it requires ${list([...requires], 'nothing')}. Name ${entry} without a key to reach it`,
      );
  }
};

const describeFill = (resolved: Resolved): string =>
  resolved.kind === 'group'
    ? resolved.group.at
    : resolved.group
      ? `${show(resolved)} in ${resolved.group.at}`
      : show(resolved);

const matches = (pattern: string, name: string): boolean =>
  new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`).test(name);

const checkFenced = (state: State, scope: Scope, ref: Resolved, tests: boolean, where: string, entry: string) => {
  const { boundary } = scope;
  if (ref.kind !== 'package' || !boundary.fence) return;
  const allowed = [...boundary.packages, ...(tests ? boundary.testPackages : [])];
  if (allowed.some((pattern) => matches(pattern, ref.pattern))) return;
  const key = tests ? boundary.testKey : 'dependencies';
  fail(state, where, entry, `outside the fence of ${boundary.name}; add it to ${boundary.name}.${key}`);
};

const packageOf = (entry: string): PackageRefData | undefined => {
  if (entry.startsWith('npm:')) return { kind: 'package', pattern: entry.slice(4) };
  if (entry.startsWith('node:') || entry.startsWith('virtual:')) return { kind: 'package', pattern: entry };
  return undefined;
};

const moduleOrPackage = (
  state: State,
  scope: Scope,
  entry: string,
  tests: boolean,
  where: string,
): RefData | undefined => {
  const resolved = resolveName(state, scope, entry, tests, where);
  if (resolved?.kind !== 'group') return resolved;
  return fail(state, where, entry, `${entry} is a group, ${resolved.group.at}; name a module here`);
};

const resolveName = (
  state: State,
  scope: Scope,
  entry: string,
  tests: boolean,
  where: string,
): Resolved | undefined => {
  const pkg = packageOf(entry);
  if (pkg)
    return pkg.pattern === '' || pkg.pattern === 'virtual:' ? fail(state, where, entry, 'a package has a name') : pkg;
  const [head, ...rest] = entry.split('.');
  const top = head === 'top';
  const parts = top ? rest : [head!, ...rest];
  if (parts.length === 0 || parts.length > 2 || !parts.every(isName))
    return fail(state, where, entry, 'a name is a module, a module and one of its surfaces, or an input');
  const whole = parts.join('.');
  const [module, surface] = searchedFrom(scope, top).some((level) => level.names.has(whole))
    ? [whole, undefined]
    : (parts as [string, string | undefined]);
  const name: Name = { module, ...(surface === undefined ? {} : { surface }), top, tests, where, entry };
  const group = top ? undefined : groupRef(state, scope, name, parts.length);
  if (group !== undefined) return group ?? undefined;
  const named = moduleRef(state, scope, name);
  if (named !== undefined) return named ?? undefined;
  return inputRef(state, scope, name) ?? outOfScope(state, scope, name);
};

interface Name {
  module: string;
  surface?: string;
  top: boolean;
  tests: boolean;
  where: string;
  entry: string;
}

const levelsOf = (scope: Scope): Scope[] => {
  const levels: Scope[] = [];
  for (let at: Scope | undefined = scope; at; at = at.parent) levels.push(at);
  return levels;
};

const searchedFrom = (scope: Scope, top: boolean): Scope[] => {
  const levels = levelsOf(scope);
  return top ? [levels.at(-1)!] : levels;
};

const groupRef = (state: State, scope: Scope, name: Name, parts: number): GroupUse | null | undefined => {
  const levels = levelsOf(scope);
  const up = levels.findIndex((level) => level.names.has(name.module) || level.groups.has(name.module));
  const group = up === -1 || levels[up]!.names.has(name.module) ? undefined : levels[up]!.groups.get(name.module);
  if (!group) return undefined;
  if (parts > 1) return fail(state, name.where, name.entry, `${name.module} is a group, which has no surfaces`) ?? null;
  if (group.test && !name.tests)
    return fail(state, name.where, name.entry, `${group.at} is a test group, which only test code may name`) ?? null;
  const refs = group.refs.map((ref) =>
    ref.kind === 'module' && !ref.top && up > 0 ? { ...ref, up: (ref.up ?? 0) + up } : ref,
  );
  return { kind: 'group', group, refs };
};

const moduleRef = (state: State, scope: Scope, name: Name): RefData | null | undefined => {
  const found = searchedFrom(scope, name.top).find((level) => level.names.has(name.module));
  if (!found) return undefined;
  if (found === scope && name.module === scope.own) {
    fail(state, name.where, name.entry, `a module reaches its own files already`);
    return null;
  }
  const up = levelsOf(scope).indexOf(found);
  const ref: RefData = {
    kind: 'module',
    module: name.module,
    ...(name.surface === undefined ? {} : { surface: name.surface }),
    ...(up > 0 ? { up } : {}),
    ...(name.top ? { top: true as const } : {}),
  };
  state.pending.push({ ref, where: name.where, archetype: found.archetype, tests: name.tests });
  return ref;
};

const isInput = (scope: Scope, name: string, tests: boolean): boolean =>
  scope.inputs.has(name) || (tests && scope.testInputs.has(name));

const inputRef = (state: State, scope: Scope, name: Name): RefData | undefined => {
  if (name.top) return undefined;
  const whole = isInput(scope, name.entry, name.tests);
  if (!whole && !isInput(scope, name.module, name.tests)) return undefined;
  const ref: RefData = {
    kind: 'required',
    name: whole ? name.entry : name.module,
    ...(whole || name.surface === undefined ? {} : { surface: name.surface }),
  };
  state.pending.push({ ref, where: name.where, archetype: scope.archetype, tests: name.tests });
  return ref;
};

const outOfScope = (state: State, scope: Scope, { module, top, tests, where, entry }: Name): undefined => {
  const inScope = visibleNames(scope, top, tests);
  const testInput =
    !tests && scope.testInputs.has(module) ? `; ${module} is a test input, which only test code may name` : '';
  const { boundary } = scope;
  const through = boundary.fence ? 'dependencies' : 'requires';
  const hints =
    testInput !== ''
      ? []
      : boundary.name !== rootName && !top
        ? [`a module outside ${boundary.name} comes in through ${boundary.name}.${through}`]
        : entry === module && /^[\w-]+$/.test(module) && where.endsWith('dependencies')
          ? [`a package is npm:${module}`]
          : [];
  return fail(
    state,
    where,
    entry,
    `no module or input called ${module} here${testInput}; in scope: ${list(inScope.sort(), 'nothing')}` +
      hints.map((hint) => `. ${hint[0]!.toUpperCase()}${hint.slice(1)}`).join(''),
  );
};

const visibleNames = (scope: Scope, top: boolean, tests: boolean): string[] => {
  const inputs = top ? [] : [...scope.inputs, ...(tests ? scope.testInputs : [])];
  const names = searchedFrom(scope, top).flatMap((level) => [
    ...[...level.names].filter((name) => level !== scope || name !== scope.own),
    ...(top ? [] : [...level.groups.values()].filter((group) => tests || !group.test).map((group) => group.name)),
  ]);
  return [...new Set([...names, ...inputs])];
};

const fail = (state: State, where: string, entry: string, problem: string): undefined => {
  state.fail(`${where}: '${entry}': ${problem}`);
  return undefined;
};

const exposes = (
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
  if (Array.isArray(value) && surfacesAllowed)
    return { kind: 'surfaces', surfaces: surfaces(state, scope, where, value, tests) };
  state.fail(`${where}: expected all, ${surfacesAllowed ? 'a list of its modules, ' : ''}or { files: [...] }`);
  return undefined;
};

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
