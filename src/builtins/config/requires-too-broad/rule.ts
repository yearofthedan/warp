import {
  type ArchetypeData,
  type ConfigData,
  type DirModuleData,
  type RefData,
  usersOf,
} from '../../../domain/config/data.ts';
import { show } from '../../../domain/config/text.ts';
import { declarationOf } from '../../../domain/model/resolve.ts';
import { type Finding, noOptions, type ProjectContext, type ProjectRule } from '../../../domain/rules/rule.ts';

const id = 'requires-too-broad';

interface Blanket {
  declaredIn: string;
  slot: string;
  group: string;
  refs: RefData[];
  uses: DirModuleData[];
}

type Context = Pick<ProjectContext<object>, 'config' | 'model' | 'atModule'>;

export const requiresTooBroad: ProjectRule = {
  id,
  scope: 'project',
  parseOptions: noOptions,
  check: (context) =>
    blankets(context)
      .filter(({ uses }) => uses.some((use) => isOn(context, use)))
      .map((blanket) => finding(context.config.file, blanket)),
};

const blankets = ({ config }: Context): Blanket[] => {
  const holders = new Map(
    Object.values(config.archetypes).flatMap((holder) => holder.modules.map((module) => [module, holder] as const)),
  );
  return Object.values(config.archetypes)
    .filter((archetype) => archetype.inline !== true)
    .flatMap((archetype) => {
      const uses = usersOf(config.archetypes, archetype);
      const passesDown = (use: DirModuleData, slot: string, refs: readonly RefData[]) =>
        refs.some((ref) => isSlot(config.archetypes, holders.get(use)!, ref, archetype, slot));
      return [
        ...filled(archetype, 'requires', archetype.requires, uses, (use) => use.groupInputs, passesDown),
        ...filled(
          archetype,
          'test.requires',
          archetype.testRequires ?? [],
          uses,
          (use) => use.testGroupInputs,
          passesDown,
        ),
      ];
    });
};

const isSlot = (
  archetypes: ConfigData['archetypes'],
  at: ArchetypeData,
  ref: RefData,
  archetype: ArchetypeData,
  slot: string,
): boolean => {
  if (at.inline !== true) return at === archetype && ref.kind === 'required' && ref.name === slot;
  const outside = archetypes[at.parent!]!;
  if (at.fence !== true) return isSlot(archetypes, outside, ref, archetype, slot);
  if (ref.kind !== 'required') return false;
  const [fence] = usersOf({ [outside.name]: outside }, at);
  const bound = fence!.inputs?.[ref.name];
  return bound !== undefined && isSlot(archetypes, outside, bound, archetype, slot);
};

const filled = (
  archetype: ArchetypeData,
  side: 'requires' | 'test.requires',
  slots: readonly string[],
  uses: DirModuleData[],
  inputs: (use: DirModuleData) => Record<string, RefData[]> | undefined,
  passesDown: (use: DirModuleData, slot: string, refs: readonly RefData[]) => boolean,
): Blanket[] => {
  const found = new Map<string, Blanket>();
  for (const use of uses) {
    for (const [slot, refs] of Object.entries(inputs(use) ?? {}).filter(([name]) => slots.includes(name))) {
      if (passesDown(use, slot, refs)) continue;
      const group = refs[0]?.group?.at ?? slot;
      const key = `${slot}\0${group}`;
      const blanket = found.get(key) ?? { declaredIn: `${archetype.name}.${side}`, slot, group, refs, uses: [] };
      blanket.uses.push(use);
      found.set(key, blanket);
    }
  }
  return [...found.values()];
};

const isOn = ({ config, model, atModule }: Context, use: DirModuleData): boolean =>
  model.modules.some((view) => declarationOf(config, view) === use && atModule(view).on);

const finding = (file: string, { declaredIn, slot, group, refs }: Blanket): Finding => {
  const entries = refs.map(show);
  const modules = refs.filter((ref) => ref.kind !== 'package').map(show);
  const packages = refs.filter((ref) => ref.kind === 'package').map(show);
  return {
    rule: id,
    key: `${id}:${declaredIn}->${slot}<-${group}`,
    file,
    line: 1,
    value: entries.length,
    message:
      `${declaredIn} names ${slot}, which its uses fill with the group ${group} as a whole: ${entries.join(', ')}. ` +
      advice(modules, packages),
    details: { declaredIn, slot, group, modules, packages },
  };
};

const advice = (modules: readonly string[], packages: readonly string[]): string => {
  const require = modules.length > 0 ? `require [${modules.join(', ')}]` : 'drop the slot';
  const name =
    packages.length > 0 ? `, and name ${packages.join(', ')} in the dependencies of the modules that use them` : '';
  return `Say what it needs instead: ${require}${name}.`;
};
