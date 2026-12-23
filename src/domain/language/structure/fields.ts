import { type Block, blocks } from './blocks.ts';
import type { State } from './state.ts';
import type { ArchetypeData } from '../../config/data.ts';
import { isName, isRecord } from '../shared/shared.ts';

export const record = (state: State, where: string, value: unknown): Record<string, unknown> => {
  if (isRecord(value)) return value;
  state.fail(`${where}: expected a mapping`);
  return {};
};

export const checkKeys = (state: State, where: string, def: Record<string, unknown>, block: Block) => {
  const { called, keys } = blocks[block];
  for (const key of Object.keys(def).filter((key) => !keys.includes(key)))
    state.fail(`${where}: unknown key ${key}; ${called} takes ${keys.join(', ')}`);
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

export const flag = (state: State, where: string, value: unknown): boolean => {
  if (value !== undefined && value !== true) state.fail(`${where}: expected true, or leave it out`);
  return value !== undefined;
};

export const publicly = (state: State, where: string, value: unknown): { public?: true } =>
  flag(state, `${where}.public`, value) ? { public: true } : {};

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
  block: Block = 'test',
): Record<string, unknown> => {
  if (value === undefined) return {};
  if (!isRecord(value)) {
    state.fail(`${where}.test: expected a test block`);
    return {};
  }
  checkKeys(state, `${where}.test`, value, block);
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
