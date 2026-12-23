import type { ArchetypeData } from '../../config/data.ts';
import { moduleOrPackage } from '../names/resolve.ts';
import type { Scope } from '../names/scope.ts';
import type { State } from './state.ts';

export const rulesetsAt = (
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
