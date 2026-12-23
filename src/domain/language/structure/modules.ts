import { type Resolved, projectName, type Scope } from '../names/scope.ts';
import { moduleOrPackage, packageOf } from '../names/resolve.ts';
import { bindings, references } from '../names/references.ts';
import type { Fence, State } from './state.ts';
import { checkKeys, description, dirPaths, flag, nameProblem, patterns, publicly, record, strings } from './fields.ts';
import { exposes } from './exposes.ts';
import { passes } from './passed.ts';
import { rulesetsAt } from './rulesets.ts';
import type { DirModuleData, FilesModuleData, ModuleData, OfData, RefData, TestModuleData } from '../../config/data.ts';
import { isName, isRecord, list } from '../shared/shared.ts';

const self = (state: State, scope: Scope, where: string): OfData[] => {
  if (scope.archetype === projectName && !scope.passes)
    state.fail(
      `${where}.of: 'self': the project is not a module, so it has no self. Name the modules these files test, or add inherited: true to give each module its own copy, with files relative to the module's folder`,
    );
  return [{ kind: 'self' }];
};

const tests = (state: State, scope: Scope, where: string, value: unknown): OfData[] | undefined => {
  if (value === undefined) return undefined;
  return strings(state, `${where}.of`, value).flatMap((entry): OfData[] => {
    if (entry === 'self') return self(state, scope, where);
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
    ...claimed(state, name, where, def),
    using: references(state, scope, `${where}.dependencies`, def.dependencies, true),
    ...(exposed && exposed.kind !== 'surfaces' ? { exposes: exposed } : {}),
    ...rulesetsAt(state, scope, where, def.ruleset, undefined),
    ...description(state, where, def.description),
  };
};

const claimed = (
  state: State,
  name: string,
  where: string,
  def: Record<string, unknown>,
): Pick<TestModuleData, 'patterns' | 'adds'> =>
  def.files === undefined && state.passed.has(name)
    ? { patterns: [], adds: true }
    : { patterns: patterns(state, `${where}.files`, def.files) };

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
  for (const field of Object.keys(testBlock).filter((at) => !['dependencies', 'ruleset'].includes(at)))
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
    ...publicly(state, where, def.public),
    ...description(state, where, def.description),
  };
};

const requiresOf = (value: unknown): string[] => [value ?? []].flat().filter(isName);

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
    ...publicly(state, where, def.public),
    ...description(state, where, def.description),
  };
  return [module];
};

const inherited = (state: State, where: string, def: Record<string, unknown>): { inherited?: true } => {
  if (!flag(state, `${where}.inherited`, def.inherited)) return {};
  if (def.dir !== undefined || def.archetype !== undefined)
    state.fail(
      `${where}.inherited: each module below looks for files in its own folder; give this module files, not dir or archetype`,
    );
  return { inherited: true };
};

export const productionModule = (state: State, scope: Scope, name: string, raw: unknown): ModuleData[] => {
  const where = `${scope.archetype}.${name}`;
  const def = record(state, where, raw);
  if (nameProblem(name)) state.fail(`${where}: a module's name has no dots, not '${name}'`);
  if (name === 'self')
    state.fail(`${where}: self names the module that declares tests in of; give this module another name`);
  checkKeys(state, where, def, 'module');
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

export const testModule = (state: State, scope: Scope, name: string, raw: unknown): ModuleData[] => {
  const where = `${scope.archetype}.${name}`;
  const def = record(state, where, raw);
  if (nameProblem(name)) state.fail(`${where}: a module's name has no dots, not '${name}'`);
  if (name === 'self')
    state.fail(`${where}: self names the module that declares tests in of; give this module another name`);
  checkKeys(state, where, def, 'testModule');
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
  state.archetype(where, def, {
    block: 'module',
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
