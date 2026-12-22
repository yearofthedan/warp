import { type Naming, refsOf, type Resolved, type Scope } from './scope.ts';
import { checkFenced, resolveName } from './resolve.ts';
import type { RefData } from '../../config/data.ts';
import { show } from '../../config/text.ts';
import { isName, isRecord, list } from '../shared/shared.ts';

export interface Bound {
  bound: Record<string, Resolved>;
  using: RefData[];
}

interface Slots {
  archetype: string;
  requires: readonly string[];
}

export const entries = (
  state: Naming,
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

export const references = (state: Naming, scope: Scope, where: string, value: unknown, tests: boolean): RefData[] =>
  entries(state, where, value).flatMap(([, entry]) => {
    const ref = resolveName(state, scope, entry, tests, where);
    if (ref) checkFenced(state, scope, ref, tests, where, entry);
    return ref ? refsOf(ref) : [];
  });

export const bindings = (
  state: Naming,
  scope: Scope,
  where: string,
  value: unknown,
  tests: boolean,
  slots?: Slots,
): Bound => {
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
  state: Naming,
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
