import { type GroupUse, levelsOf, type Naming, type Resolved, projectName, type Scope, searchedFrom } from './scope.ts';
import type { PackageRefData, RefData } from '../../config/data.ts';
import { isName, list } from '../shared/shared.ts';

interface Name {
  module: string;
  surface?: string;
  top: boolean;
  tests: boolean;
  where: string;
  entry: string;
}

export const moduleOrPackage = (
  state: Naming,
  scope: Scope,
  entry: string,
  tests: boolean,
  where: string,
): RefData | undefined => {
  const resolved = resolveName(state, scope, entry, tests, where);
  if (resolved?.kind !== 'group') return resolved;
  return fail(state, where, entry, `${entry} is a group, ${resolved.group.at}; name a module here`);
};

export const resolveName = (
  state: Naming,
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

export const packageOf = (entry: string): PackageRefData | undefined => {
  if (entry.startsWith('npm:')) return { kind: 'package', pattern: entry.slice(4) };
  if (entry.startsWith('node:') || entry.startsWith('virtual:')) return { kind: 'package', pattern: entry };
  return undefined;
};

const groupRef = (state: Naming, scope: Scope, name: Name, parts: number): GroupUse | null | undefined => {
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

const moduleRef = (state: Naming, scope: Scope, name: Name): RefData | null | undefined => {
  const found = searchedFrom(scope, name.top).find((level) => level.names.has(name.module));
  if (!found) return undefined;
  if (found === scope && name.module === scope.own) {
    fail(state, name.where, name.entry, `a module reaches its own files already`);
    return null;
  }
  const up = levelsOf(scope).indexOf(found);
  const each = scope.passes && scope.inherited.has(name.module) && !name.top;
  const ref: RefData = {
    kind: 'module',
    module: name.module,
    ...(name.surface === undefined ? {} : { surface: name.surface }),
    ...(each || up === 0 ? {} : { up }),
    ...(name.top ? { top: true as const } : {}),
    ...(each ? { each } : {}),
  };
  state.pending.push({ ref, where: name.where, archetype: found.archetype, tests: name.tests });
  return ref;
};

const isInput = (scope: Scope, name: string, tests: boolean): boolean =>
  scope.inputs.has(name) || (tests && scope.testInputs.has(name));

const inputRef = (state: Naming, scope: Scope, name: Name): RefData | undefined => {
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

const outOfScope = (state: Naming, scope: Scope, { module, top, tests, where, entry }: Name): undefined => {
  const inScope = visibleNames(scope, top, tests);
  const testInput =
    !tests && scope.testInputs.has(module) ? `; ${module} is a test input, which only test code may name` : '';
  const { boundary } = scope;
  const through = boundary.fence ? 'dependencies' : 'requires';
  const hints =
    testInput !== ''
      ? []
      : boundary.name !== projectName && !top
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

export const checkFenced = (
  state: Naming,
  scope: Scope,
  ref: Resolved,
  tests: boolean,
  where: string,
  entry: string,
) => {
  const { boundary } = scope;
  if (ref.kind !== 'package' || !boundary.fence) return;
  const allowed = [...boundary.packages, ...(tests ? boundary.testPackages : [])];
  if (allowed.some((pattern) => matches(pattern, ref.pattern))) return;
  const key = tests ? boundary.testKey : 'dependencies';
  fail(state, where, entry, `outside the fence of ${boundary.name}; add it to ${boundary.name}.${key}`);
};

const matches = (pattern: string, name: string): boolean =>
  new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`).test(name);

export const fail = (state: Naming, where: string, entry: string, problem: string): undefined => {
  state.fail(`${where}: '${entry}': ${problem}`);
  return undefined;
};
