import { type ArchetypeData, isTestData, type ModuleData, type TestModuleData } from '../../config/data.ts';
import { projectName } from '../names/scope.ts';
import type { Fail } from '../shared/shared.ts';

interface Passed {
  from: string;
  module: TestModuleData;
}

type Passing = ReadonlyMap<string, Passed>;

export type Inheritance = ReadonlyMap<string, readonly Passing[]>;

export const inheritance = (archetypes: Record<string, ArchetypeData>): Inheritance => {
  const found = new Map<string, Passing[]>();
  const seen = new Set<string>();
  const visit = (name: string, above: Passing) => {
    const archetype = archetypes[name];
    const use = [name, ...[...above].map(([module, { from }]) => `${from}.${module}`)].join('\0');
    if (!archetype || archetype.test || seen.has(use)) return;
    seen.add(use);
    found.set(name, [...(found.get(name) ?? []), above]);
    const below = passedOn(archetype, above);
    for (const module of archetype.modules) if (module.kind === 'dir') visit(module.archetype, below);
  };
  visit(projectName, new Map());
  return found;
};

const passedOn = ({ name: from, modules }: ArchetypeData, above: Passing): Passing => {
  const below = new Map(above);
  for (const module of modules) {
    if (module.kind !== 'test' || !module.inherited) continue;
    const whole = module.adds ? above.get(module.name)?.module : undefined;
    below.set(module.name, { from, module: whole ?? module });
  }
  return below;
};

export const checkInheritance = (archetypes: Record<string, ArchetypeData>, passing: Inheritance, fail: Fail) => {
  for (const archetype of Object.values(archetypes)) {
    const uses = passing.get(archetype.name) ?? [];
    for (const module of archetype.modules)
      for (const problem of problems(archetype, module, uses)) fail(`${archetype.name}.${module.name}${problem}`);
  }
};

const problems = (archetype: ArchetypeData, module: ModuleData, uses: readonly Passing[]): string[] => {
  const { name } = module;
  if (!isTestData(module)) {
    const from = uses.flatMap((above) => above.get(name)?.from ?? [])[0];
    return from ? [`: ${name} is the name of a test module inherited from ${from}; give one of them another name`] : [];
  }
  if (module.kind !== 'test') return [];
  if (archetype.test && module.inherited)
    return ['.inherited: test code has no tests of its own, so nothing in it inherits; leave inherited out'];
  if (!module.adds) return [];
  if (archetype.test || (uses.length > 0 && !uses.some((above) => above.has(name))))
    return [`: no module above ${archetype.name} has an inherited ${name} to add to, so this module needs files`];
  return uses.every((above) => above.has(name))
    ? []
    : [`: not every module that uses ${archetype.name} inherits a ${name} to add to, so this module needs files`];
};
