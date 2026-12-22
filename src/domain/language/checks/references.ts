import {
  type ArchetypeData,
  type ExposesData,
  isTestData,
  type ModuleData,
  type ModuleRefData,
} from '../../config/data.ts';
import type { PendingRef } from '../names/scope.ts';
import { type Fail, list } from '../shared/shared.ts';
import { exposesText, show } from '../../config/text.ts';

export const checkReferences = (
  archetypes: Record<string, ArchetypeData>,
  pending: readonly PendingRef[],
  fail: Fail,
) => {
  for (const entry of pending) {
    const problem = refProblem(archetypes, entry);
    if (problem) fail(`${entry.where}: '${[show(entry.ref), ...(entry.opens ?? [])].join('.')}': ${problem}`);
  }
};

const refProblem = (archetypes: Record<string, ArchetypeData>, entry: PendingRef) => {
  const { ref, archetype, tests, surface, opens } = entry;
  if (ref.kind !== 'module') return undefined;
  const module = archetypes[archetype]?.modules.find((candidate) => candidate.name === ref.module);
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
    return exposedProblem(
      ref.module,
      { exposes: module.exposes ?? { kind: 'all' }, testExposes: [] },
      ref.surface,
      true,
    );
  if (module.kind === 'files')
    return exposedProblem(ref.module, { exposes: module.exposes, testExposes: [] }, ref.surface, tests);
  const inside = archetypes[module.archetype];
  if (!inside) return undefined;
  const exposes = module.test && !inside.testExposes ? (inside.exposes ?? { kind: 'all' }) : inside.exposes;
  const subject = inside.inline ? ref.module : `${ref.module} (${module.archetype})`;
  return exposedProblem(subject, { exposes, testExposes: Object.keys(inside.testExposes ?? {}) }, ref.surface, tests);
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
  exposes: ExposesData | undefined;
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
  if (exposes === undefined && (!tests || testExposes.length === 0))
    return `${subject} exposes nothing: give it exposes, or drop the reference`;
  if (surface === undefined) return undefined;
  const surfaces = exposes?.kind === 'surfaces' ? Object.keys(exposes.surfaces) : [];
  if (surfaces.includes(surface)) return undefined;
  const named = [...surfaces, ...(tests ? testExposes : [])];
  if (exposes?.kind === 'surfaces' || named.length > 0) return `${subject} exposes ${list(named, 'nothing')}`;
  return `${subject} exposes ${exposesText(exposes)}, not named surfaces`;
};
