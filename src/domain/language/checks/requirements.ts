import { type ArchetypeData, type DirModuleData, isTestData, type RefData, usersOf } from '../../config/data.ts';
import type { PendingRef } from '../names/scope.ts';
import { exposedProblem } from './references.ts';
import { show } from '../../config/text.ts';
import { exposesOf } from '../../surface/exposesOf.ts';
import type { Fail } from '../shared/shared.ts';

interface Site {
  holder: ArchetypeData;
  module: DirModuleData;
}

const climb = (
  archetypes: Record<string, ArchetypeData>,
  archetype: ArchetypeData,
  past: (at: ArchetypeData) => boolean,
): ArchetypeData => {
  let at = archetype;
  while (at.parent !== undefined && past(at)) at = archetypes[at.parent]!;
  return at;
};

const writtenIn = (archetypes: Record<string, ArchetypeData>, archetype: ArchetypeData): ArchetypeData =>
  climb(archetypes, archetype, () => true);

const inputsHolder = (archetypes: Record<string, ArchetypeData>, archetype: ArchetypeData): ArchetypeData =>
  climb(archetypes, archetype, (at) => at.fence !== true);

const holderOf = (archetypes: Record<string, ArchetypeData>, archetype: string): string =>
  archetypes[archetype] ? inputsHolder(archetypes, archetypes[archetype]).name : archetype;

const sitesOf = (archetypes: Record<string, ArchetypeData>): Site[] =>
  Object.values(archetypes).flatMap((holder) =>
    holder.modules
      .filter((module): module is DirModuleData => module.kind === 'dir')
      .map((module) => ({ holder, module })),
  );

export const markTests = (archetypes: Record<string, ArchetypeData>, fail: Fail) => {
  for (const archetype of Object.values(archetypes).filter((candidate) => !candidate.inline)) {
    const using = usersOf(archetypes, archetype);
    const tests = using.filter((module) => module.test).length;
    if (tests === 0) continue;
    if (tests < using.length)
      fail(`${archetype.name} is used by production and test modules; an archetype holds one or the other`);
    else archetype.test = true;
  }
  for (const archetype of Object.values(archetypes))
    if (archetype.inline && writtenIn(archetypes, archetype).test) archetype.test = true;
};

export const checkInputs = (archetypes: Record<string, ArchetypeData>, pending: readonly PendingRef[], fail: Fail) => {
  const uses = pending.filter((entry) => entry.ref.kind === 'required');
  const usesOf = (archetype: string) => uses.filter((entry) => holderOf(archetypes, entry.archetype) === archetype);
  for (const archetype of Object.values(archetypes)) {
    const inputs = [...archetype.requires, ...(archetype.testRequires ?? [])];
    const shadowed = shadowsOf(archetypes, archetype.name, inputs);
    for (const [module, name] of shadowed) fail(`${module} shadows the input ${name}; rename one`);
    if (archetype.fence) continue;
    const used = new Set(usesOf(archetype.name).map((entry) => (entry.ref as { name: string }).name));
    const names = new Set(shadowed.map(([, name]) => name));
    const ownFiles = isShapeOnly(archetypes, archetype) ? archetype.requires : [];
    for (const name of inputs.filter((input) => !used.has(input) && !names.has(input) && !ownFiles.includes(input)))
      fail(`${archetype.name} requires ${name}, which none of its modules names in dependencies`);
  }
  for (const site of sitesOf(archetypes)) {
    const archetype = archetypes[site.module.archetype];
    if (archetype) checkSite(archetypes, site, archetype, usesOf(archetype.name), fail);
  }
};

const isShapeOnly = (archetypes: Record<string, ArchetypeData>, archetype: ArchetypeData): boolean =>
  Object.values(archetypes)
    .filter((candidate) => holderOf(archetypes, candidate.name) === archetype.name)
    .every((candidate) => candidate.modules.every(isTestData));

const shadowsOf = (
  archetypes: Record<string, ArchetypeData>,
  named: string,
  inputs: readonly string[],
): [string, string][] =>
  Object.values(archetypes)
    .filter((archetype) => holderOf(archetypes, archetype.name) === named)
    .flatMap((archetype) =>
      archetype.modules
        .filter((module) => inputs.includes(module.name))
        .map((module): [string, string] => [`${archetype.name}.${module.name}`, module.name]),
    );

const checkSite = (
  archetypes: Record<string, ArchetypeData>,
  { holder, module }: Site,
  archetype: ArchetypeData,
  uses: readonly PendingRef[],
  fail: Fail,
) => {
  const where = `${holder.name}.${module.name}`;
  for (const name of archetype.requires.filter((input) => !module.inputs?.[input] && !module.groupInputs?.[input]))
    fail(`${where} uses ${archetype.name}, which requires ${name}; ${binding(module.inputs, name, where)}`);
  const testBound = (input: string) => module.testInputs?.[input] ?? module.testGroupInputs?.[input];
  for (const name of (archetype.testRequires ?? []).filter((input) => !testBound(input)))
    fail(`${where} uses ${archetype.name}, whose tests require ${name}; name it in ${where}.test.dependencies`);
  const bound = { ...module.inputs, ...module.testInputs };
  for (const entry of uses) {
    const ref = entry.ref as { name: string; surface?: string };
    if (ref.surface !== undefined && (module.groupInputs?.[ref.name] ?? module.testGroupInputs?.[ref.name]))
      fail(
        `${entry.where}: '${ref.name}.${ref.surface}': ${where} binds ${ref.name} to a group, which has no surfaces`,
      );
    const given = bound[ref.name];
    if (!given || ref.surface === undefined) continue;
    const problem = surfaceProblem(archetypes, holder, given, ref.surface, entry.tests);
    if (problem)
      fail(`${entry.where}: '${ref.name}.${ref.surface}': ${where} binds ${ref.name} to ${show(given)}; ${problem}`);
  }
};

const binding = (inputs: Record<string, RefData> | undefined, name: string, where: string): string =>
  inputs?.[`npm:${name}`]
    ? `bind the package by name in ${where}.dependencies, { ${name}: npm:${name} }`
    : `name it in ${where}.dependencies`;

const archetypeAt = (archetypes: Record<string, ArchetypeData>, holder: ArchetypeData, up: number): ArchetypeData => {
  let at = holder;
  for (let left = up; left > 0 && at.parent !== undefined; left -= 1) at = archetypes[at.parent]!;
  return at;
};

const surfaceProblem = (
  archetypes: Record<string, ArchetypeData>,
  holder: ArchetypeData,
  binding: RefData,
  surface: string,
  tests: boolean,
): string | undefined => {
  if (binding.kind === 'package') return `a package has no surfaces`;
  if (binding.surface !== undefined) return `${show(binding)} is a surface already`;
  if (binding.kind === 'required') return undefined;
  const at = archetypeAt(archetypes, holder, binding.up ?? 0);
  const module = at.modules.find((candidate) => candidate.name === binding.module);
  if (module?.kind !== 'dir') return `${binding.module} has no named surfaces`;
  const inside = archetypes[module.archetype]!;
  return exposedProblem(
    binding.module,
    { exposes: exposesOf(inside), testExposes: Object.keys(inside.testExposes ?? {}) },
    surface,
    tests,
  );
};
