import {
  type ArchetypeData,
  type ExposesData,
  isTestData,
  type ModuleData,
  type ModuleRefData,
} from '../../config/data.ts';
import { type PendingRef, rootName } from '../names/scope.ts';
import type { Inheritance } from './inheritance.ts';
import { type Fail, list } from '../shared/shared.ts';
import { show } from '../../config/text.ts';
import { exposesOf } from '../../surface/exposesOf.ts';
import { exposesText } from '../../surface/exposesText.ts';

export const checkReferences = (
  archetypes: Record<string, ArchetypeData>,
  passing: Inheritance,
  pending: readonly PendingRef[],
  fail: Fail,
) => {
  for (const entry of pending) {
    const problem = refProblem(archetypes, passing, entry);
    if (problem) fail(`${entry.where}: '${[show(entry.ref), ...(entry.opens ?? [])].join('.')}': ${problem}`);
  }
};

const refProblem = (archetypes: Record<string, ArchetypeData>, passing: Inheritance, entry: PendingRef) => {
  const { ref, archetype, tests, surface, opens } = entry;
  if (ref.kind !== 'module') return undefined;
  const uses = passing.get(archetype) ?? [];
  const written = archetypes[archetype]?.modules.find((candidate) => candidate.name === ref.module);
  if (written?.kind === 'test' && written.inherited && archetype === rootName && !ref.each)
    return `${ref.module} is for the modules below the root, which has no ${ref.module} of its own`;
  const module = written ?? uses[0]?.get(ref.module)?.module;
  if (archetypes[archetype]?.test && !module) return `${archetype} is test code, which inherits nothing`;
  if (!written && uses.some((above) => !above.has(ref.module)))
    return `not every module that uses ${archetype} inherits a ${ref.module}`;
  if (!module) return undefined;
  return opens ? pathProblem(archetypes, module, opens) : namingProblem(archetypes, module, ref, tests, surface);
};

const namingProblem = (
  archetypes: Record<string, ArchetypeData>,
  module: ModuleData,
  ref: ModuleRefData,
  tests: boolean,
  surface: true | undefined,
) => {
  if (isTestData(module) && !tests)
    return surface
      ? `${ref.module} is a test module, and exposes is production code: name it in test.exposes`
      : `${ref.module} is a test module, which only test code may name`;
  if (module.kind === 'test')
    return exposedProblem(ref.module, { exposes: exposesOf(module), testExposes: [] }, ref.surface, true);
  if (module.kind === 'files')
    return exposedProblem(ref.module, { exposes: exposesOf(module), testExposes: [] }, ref.surface, tests);
  const inside = archetypes[module.archetype];
  if (!inside) return undefined;
  const subject = inside.inline ? ref.module : `${ref.module} (${module.archetype})`;
  return exposedProblem(
    subject,
    {
      exposes: exposesOf({ ...inside, ...(module.test ? { test: true } : {}) }),
      testExposes: Object.keys(inside.testExposes ?? {}),
    },
    ref.surface,
    tests,
  );
};

const pathProblem = (
  archetypes: Record<string, ArchetypeData>,
  module: ModuleData,
  path: readonly string[],
): string | undefined => {
  let at = module;
  for (const name of path) {
    const next =
      at.kind === 'dir' ? archetypes[at.archetype]?.modules.find((candidate) => candidate.name === name) : undefined;
    if (!next) return `${at.name} declares no module ${name}`;
    at = next;
  }
  return undefined;
};

interface Surfaces {
  exposes: ExposesData;
  testExposes: readonly string[];
}

export const exposedProblem = (
  subject: string,
  { exposes, testExposes }: Surfaces,
  surface: string | undefined,
  tests: boolean,
): string | undefined => {
  if (surface !== undefined && testExposes.includes(surface))
    return tests ? undefined : `${surface} is a test surface of ${subject}, which only test code may name`;
  if (exposes.kind === 'none' && (!tests || testExposes.length === 0))
    return `${subject} exposes nothing: list what it offers in its exposes, or drop the reference`;
  if (surface === undefined) return undefined;
  const surfaces = exposes.kind === 'surfaces' ? Object.keys(exposes.surfaces) : [];
  if (surfaces.includes(surface)) return undefined;
  const named = [...surfaces, ...(tests ? testExposes : [])];
  if (exposes.kind === 'surfaces' || named.length > 0) return `${subject} exposes ${list(named, 'nothing')}`;
  return `${subject} exposes ${exposesText(exposes)}, not named surfaces`;
};
