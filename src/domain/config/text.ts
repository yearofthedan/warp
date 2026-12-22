import type { RefData } from './data.ts';

export const packageText = (pattern: string): string =>
  pattern.startsWith('node:') || pattern.startsWith('virtual:') ? pattern : `npm:${pattern}`;

export const show = (ref: RefData): string =>
  ref.kind === 'package'
    ? packageText(ref.pattern)
    : `${ref.kind === 'module' && ref.top ? 'top.' : ''}${ref.kind === 'required' ? ref.name : ref.module}${ref.surface === undefined ? '' : `.${ref.surface}`}`;

const scoped = '.archetypes.';

export const kindName = (archetype: string): string => {
  const at = archetype.lastIndexOf(scoped);
  return at === -1 ? archetype : archetype.slice(at + scoped.length);
};
