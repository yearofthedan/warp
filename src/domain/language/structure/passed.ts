import { isRecord } from '../shared/shared.ts';

export const passes = (def: unknown): boolean => isRecord(def) && def.inherited !== undefined;

export const passedNames = (def: unknown): string[] => {
  if (!isRecord(def)) return [];
  const tests = isRecord(def.test) && isRecord(def.test.modules) ? def.test.modules : {};
  const inside = [def.modules, def.archetypes].flatMap((block) => (isRecord(block) ? Object.values(block) : []));
  return [...Object.keys(tests).filter((name) => passes(tests[name])), ...inside.flatMap(passedNames)];
};
