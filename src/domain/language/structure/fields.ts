import type { State } from './state.ts';
import type { ArchetypeData } from '../../config/data.ts';
import { isName, isRecord } from '../shared/shared.ts';

export const moduleKeys = [
  'description',
  'dir',
  'files',
  'entry',
  'archetype',
  'dependencies',
  'exposes',
  'public',
  'modules',
  'provides',
  'archetypes',
  'test',
  'ruleset',
];
export const archetypeKeys = [
  'description',
  'marker',
  'requires',
  'entry',
  'exposes',
  'public',
  'provides',
  'archetypes',
  'modules',
  'test',
  'ruleset',
];
export const projectKeys = ['description', 'provides', 'modules', 'test', 'ruleset'];
export const projectTestKeys = ['provides', 'modules', 'ruleset'];
const testKeys = ['requires', 'dependencies', 'provides', 'exposes', 'modules', 'ruleset'];
const kindOf = new Map<readonly string[], string>([
  [archetypeKeys, 'an archetype'],
  [projectKeys, 'the project'],
  [projectTestKeys, "the project's test block"],
  [testKeys, 'a test block'],
]);
export const testModuleKeys = [
  'description',
  'inherited',
  'dir',
  'files',
  'archetype',
  'of',
  'dependencies',
  'exposes',
  'modules',
  'ruleset',
];

export const record = (state: State, where: string, value: unknown): Record<string, unknown> => {
  if (isRecord(value)) return value;
  state.fail(`${where}: expected a mapping`);
  return {};
};

export const checkKeys = (state: State, where: string, def: Record<string, unknown>, keys: readonly string[]) => {
  for (const key of Object.keys(def).filter((key) => !keys.includes(key)))
    state.fail(`${where}: unknown key ${key}; ${kindOf.get(keys) ?? 'a module'} takes ${keys.join(', ')}`);
};

export const strings = (state: State, where: string, value: unknown): string[] => {
  if (value === undefined) return [];
  const items = Array.isArray(value) ? value : [value];
  if (!items.every(isName)) state.fail(`${where}: expected a name or a list of names`);
  return items.filter(isName);
};

export const description = (state: State, where: string, value: unknown): { description?: string } => {
  if (value === undefined) return {};
  if (typeof value !== 'string') state.fail(`${where}.description: expected a string`);
  return typeof value === 'string' ? { description: value } : {};
};

const flag = (state: State, where: string, value: unknown): boolean => {
  if (value !== undefined && value !== true) state.fail(`${where}: expected true, or leave it out`);
  return value !== undefined;
};

export const publicly = (state: State, where: string, value: unknown): { public?: true } =>
  flag(state, `${where}.public`, value) ? { public: true } : {};

export const inherited = (state: State, where: string, def: Record<string, unknown>): { inherited?: true } => {
  if (!flag(state, `${where}.inherited`, def.inherited)) return {};
  if (def.dir !== undefined || def.archetype !== undefined)
    state.fail(
      `${where}.inherited: each module below looks for files in its own folder; give this module files, not dir or archetype`,
    );
  return { inherited: true };
};

export const marker = (state: State, where: string, value: unknown): Pick<ArchetypeData, 'identify'> => {
  if (value === undefined) return {};
  if (isName(value)) return { identify: { marker: value } };
  state.fail(`${where}.marker: expected a file pattern, such as '{name}.dom.ts'`);
  return {};
};

export const testBlock = (
  state: State,
  where: string,
  value: unknown,
  keys: readonly string[] = testKeys,
): Record<string, unknown> => {
  if (value === undefined) return {};
  if (!isRecord(value)) {
    state.fail(`${where}.test: expected a test block`);
    return {};
  }
  checkKeys(state, `${where}.test`, value, keys);
  return value;
};

export const patterns = (state: State, where: string, value: unknown): string[] => {
  const found = strings(state, where, value);
  if (found.length === 0) state.fail(`${where}: expected a file pattern or a list of them`);
  return found;
};

export const dirPaths = (state: State, where: string, value: unknown): string[] =>
  patterns(state, where, value).map((path) => {
    const segments = path.split('/');
    if (segments.some((segment) => segment === '' || segment === '.' || segment === '..' || segment === '**'))
      state.fail(`${where}: a dir is folder names or '*', a whole segment each, not '${path}'`);
    if (segments.filter((segment) => segment === '*').length > 1)
      state.fail(`${where}: one '*' per dir, which names each instance {name}; '${path}' has more`);
    return segments.map((segment) => (segment === '*' ? '{name}' : segment)).join('/');
  });

export const nameProblem = (name: string): boolean => !isName(name) || name.includes('.');
