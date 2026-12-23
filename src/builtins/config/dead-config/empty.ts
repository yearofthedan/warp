import { isTestData, type ModuleData } from '../../../domain/config/data.ts';
import { inheritedAt } from '../../../domain/model/inherited.ts';
import type { ModuleView } from '../../../domain/model/resolve.ts';
import type { Finding } from '../../../domain/rules/rule.ts';
import { titleOf } from '../../place.ts';
import { type Context, holdersOf, instancesOf, unused } from './declarations.ts';

export const emptyModules = (context: Context): Finding[] =>
  Object.values(context.config.archetypes).flatMap((archetype) => {
    const instances = instancesOf(context, archetype.name);
    if (!instances.some((instance) => context.atModule(instance).on)) return [];
    return archetype.modules
      .filter((module) => holdersOf(context, module).length === 0)
      .map((module) => {
        const declaredIn = `${archetype.name}.${module.name}`;
        return unused(context.config, declaredIn, `${declaredIn} ${problem(context, module, instances)}`, {
          kind: 'empty',
          declaredIn,
          layer: isTestData(module) ? 'test' : 'production',
          selector: selectorText(module),
        });
      });
  });

const problem = ({ config }: Context, module: ModuleData, instances: ModuleView[]): string => {
  const test = module.kind === 'test' ? module : undefined;
  const places = instances.map(titleOf).join(', ');
  const where = test?.inherited ? `any module that inherits it from ${places}` : places;
  if (!test?.adds) {
    return `matches no files: ${selectorText(module)} finds nothing in ${where}. Fix the pattern, or remove the module.`;
  }
  const whole = inheritedAt(config, instances[0]!).get(module.name)!.data;
  return `adds to the inherited ${module.name}, but ${selectorText(whole)} finds nothing in ${where}. Remove it.`;
};

const shown = (patterns: readonly string[]): string => {
  const items = patterns
    .map((pattern) => pattern.replaceAll('{name}', '*'))
    .map((pattern) => (/^[\w./-]+$/.test(pattern) ? pattern : `'${pattern}'`));
  return items.length === 1 ? items[0]! : `[${items.join(', ')}]`;
};

const selectorText = (module: ModuleData): string => {
  if (module.kind === 'dir') return `dir: ${shown(module.paths)}`;
  return `files: ${shown(module.patterns)}`;
};
