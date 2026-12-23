import {
  type ArchetypeData,
  type ConfigData,
  isTestData,
  type ModuleData,
  type RefData,
  usersOf,
} from '../../../domain/config/data.ts';
import type { Declared as Member, FileFacts } from '../../../domain/facts/facts.ts';
import type { Grant } from '../../../domain/model/reach.ts';
import { show } from '../../../domain/config/text.ts';
import { archetypeOf, type ModuleView } from '../../../domain/model/resolve.ts';
import type { Finding } from '../../../domain/rules/rule.ts';
import { listsPackage } from '../../packages.ts';
import { titleOf } from '../../place.ts';
import { type Context, holdersOf, instancesOf, type Layer, unused, within } from './declarations.ts';

interface Declared {
  ref: RefData;
  declaredIn: string;
  layer: Layer;
  holders: ModuleView[];
  ending: string;
  group?: true;
  onlyTests?: true;
}

export const unusedGrants = (context: Context): Finding[] => {
  const used = usedRefs(context, () => true);
  const inProduction = usedRefs(context, (path) => !context.model.isTest(path));
  return declared(context, used, inProduction)
    .filter(({ ref, holders }) => !used.has(ref) && holders.some((holder) => context.atModule(holder).on))
    .map(({ ref, declaredIn, layer, holders, ending, group, onlyTests }) => {
      const using = show(ref);
      const modules = holders.map((holder) => holder.id);
      const names = holders.map(titleOf).join(', ');
      const files = group ? `the modules that take ${declaredIn.slice(declaredIn.lastIndexOf('.') + 1)}` : names;
      const message = `${declaredIn} names ${using}, but ${onlyTests ? 'only test code in' : 'nothing in'} ${files} imports through it. ${ending}`;
      return unused(context.config, `${declaredIn}->${using}`, message, {
        kind: 'grant',
        declaredIn,
        layer,
        using,
        modules,
      });
    });
};

const fenceEntries = (
  context: Context,
  archetype: ArchetypeData,
  used: ReadonlySet<RefData>,
  inProduction: ReadonlySet<RefData>,
): Declared[] => {
  const instances = instancesOf(context, archetype.name);
  const usedBy = (name: string, layer: Layer, refs: ReadonlySet<RefData>, counts: (path: string) => boolean) =>
    bindingsOf(context.config, archetype, name, layer).some((ref) => isUsed(context, ref, refs, instances, counts));
  const isTest = (path: string) => context.model.isTest(path);
  const entry = (name: string, layer: Layer, key: string, ending: string, onlyTests?: true): Declared => ({
    ref: { kind: 'required', name },
    declaredIn: `${archetype.name}.${key}`,
    layer,
    holders: instances,
    ending,
    ...(onlyTests ? { onlyTests } : {}),
  });
  const production = archetype.requires
    .filter((name) =>
      archetype.test
        ? !usedBy(name, 'production', used, isTest)
        : !usedBy(name, 'production', inProduction, (path) => !isTest(path)),
    )
    .map((name) =>
      usedBy(name, 'production', used, isTest)
        ? entry(name, 'production', 'dependencies', `Move it to ${archetype.name}.test.dependencies.`, true)
        : entry(name, 'production', 'dependencies', 'Remove it.'),
    );
  const tests = (archetype.testRequires ?? [])
    .filter((name) => !usedBy(name, 'test', used, isTest))
    .map((name) => entry(name, 'test', 'test.dependencies', 'Remove it.'));
  return [...production, ...tests];
};

const isUsed = (
  context: Context,
  ref: RefData,
  used: ReadonlySet<RefData>,
  instances: readonly ModuleView[],
  counts: (path: string) => boolean,
): boolean =>
  used.has(ref) ||
  (ref.kind === 'package' &&
    context.project.files.some(
      (file) =>
        counts(file.path) &&
        instances.some((instance) => within(context.model.moduleOf(file.path), instance)) &&
        file.externals.some((external) => listsPackage(ref.pattern, external)),
    ));

const declared = (context: Context, used: ReadonlySet<RefData>, inProduction: ReadonlySet<RefData>): Declared[] => {
  const usedEntries = usedGroupEntries(used);
  return Object.values(context.config.archetypes).flatMap((archetype) => {
    const instances = instancesOf(context, archetype.name);
    const fenced = archetype.fence === true;
    const unusedInputs = new Set(
      fenced
        ? []
        : archetype.requires.filter(
            (name) => !bindingsOf(context.config, archetype, name).some((ref) => used.has(ref)),
          ),
    );
    const requires = [
      ...[...unusedInputs].map((name) => ({
        ref: { kind: 'required' as const, name },
        declaredIn: `${archetype.name}.requires`,
        layer: 'production' as const,
        holders: instances,
        ending: 'Remove it, with its binding at each use.',
      })),
      ...(fenced ? fenceEntries(context, archetype, used, inProduction) : []),
    ];
    const modules = archetype.modules.flatMap((module): Declared[] => {
      const holders = holdersOf(context, module);
      const layer: Layer = isTestData(module) ? 'test' : 'production';
      return module.using
        .filter((ref) => ref.group === undefined && !fills(context.config, module, ref))
        .filter((ref) => ref.kind !== 'required' || !unusedInputs.has(ref.name))
        .map((ref) => ({
          ref,
          declaredIn: `${archetype.name}.${module.name}.dependencies`,
          layer,
          holders,
          ending: 'Remove it.',
        }));
    });
    const groups = (archetype.groups ?? []).flatMap((group) =>
      group.refs
        .filter((_, index) => !usedEntries.has(entryKey(group.at, index)))
        .map((ref) => ({
          ref,
          declaredIn: group.at,
          layer: group.test ? ('test' as const) : ('production' as const),
          holders: instances,
          ending: 'Remove it.',
          group: true as const,
        })),
    );
    const extras = archetype.modules.flatMap((module) =>
      testExtras(context.config, module).map((ref) => ({
        ref,
        declaredIn: `${archetype.name}.${module.name}.test.dependencies`,
        layer: 'test' as const,
        holders: holdersOf(context, module),
        ending: 'Remove it.',
      })),
    );
    return [...requires, ...modules, ...groups, ...extras];
  });
};

const testExtras = (config: ConfigData, module: ModuleData): RefData[] => {
  if (module.kind !== 'dir' || !module.testInputs) return [];
  const required = archetypeOf(config, module)!.testRequires ?? [];
  return Object.entries(module.testInputs)
    .filter(([name]) => !required.includes(name))
    .map(([, ref]) => ref);
};

const fills = (config: ConfigData, module: ModuleData, ref: RefData): boolean =>
  module.kind === 'dir' &&
  Object.entries(module.inputs ?? {}).some(
    ([name, bound]) => bound === ref && archetypeOf(config, module)!.requires.includes(name),
  );

const bindingsOf = (
  config: ConfigData,
  archetype: ArchetypeData,
  name: string,
  layer: Layer = 'production',
): RefData[] =>
  usersOf(config.archetypes, archetype).flatMap((module) =>
    layer === 'test'
      ? [...(module.testInputs?.[name] ? [module.testInputs[name]] : []), ...(module.testGroupInputs?.[name] ?? [])]
      : [...(module.inputs?.[name] ? [module.inputs[name]] : []), ...(module.groupInputs?.[name] ?? [])],
  );

const entryKey = (at: string, index: number): string => `${at}#${index}`;

const usedGroupEntries = (used: ReadonlySet<RefData>): Set<string> =>
  new Set([...used].flatMap((ref) => (ref.group ? [entryKey(ref.group.at, ref.group.index)] : [])));

const usedRefs = (context: Context, counts: (path: string) => boolean): Set<RefData> => {
  const { project, verdicts } = context;
  const used = new Set<RefData>();
  for (const file of project.files.filter((candidate) => counts(candidate.path))) {
    const reach = verdicts.reach(file.path) ?? [];
    for (const grant of reach) {
      if (!grant.declared || !(importsThrough(grant, file) || chainsThrough(context, grant, file))) continue;
      used.add(grant.declared);
      for (const bound of grant.via ?? []) used.add(bound);
    }
  }
  return used;
};

const importsThrough = (grant: Grant, file: FileFacts): boolean =>
  grant.package === undefined
    ? file.imports.some((edge) => grant.files.has(edge.via ?? edge.to))
    : file.externals.some((external) => listsPackage(grant.package!, external));

const chainsThrough = ({ model, verdicts }: Context, grant: Grant, { path, routes }: FileFacts): boolean => {
  const reader = model.moduleOf(path);
  const handsOver = ({ file }: Member): boolean =>
    !grant.files.has(file) && model.moduleOf(file) !== reader && verdicts.verdict(path, file)?.allowed === true;
  return routes.some(({ members }) => {
    const first = members.findIndex(handsOver);
    return first !== -1 && members.slice(first + 1).some(({ file }) => grant.files.has(file));
  });
};
