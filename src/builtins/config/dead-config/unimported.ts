import { archetypeOf, ancestors, isPublic, type ModuleView } from '../../../domain/model/resolve.ts';
import type { Finding } from '../../../domain/rules/rule.ts';
import { titleOf } from '../../place.ts';
import { type Context, unused, within } from './declarations.ts';

export const unimportedModules = (context: Context): Finding[] => {
  const uses = [...usesIn(context), ...usesOutside(context)];
  const open = context.model.modules.filter((module) => context.held.has(module) && isOpen(context, module));
  const dead = new Set(open.filter((module) => !isImported(uses, module)));
  const outermost = [...dead].filter((module) => ![...ancestors(module)].some((above) => dead.has(above)));
  return [...Map.groupBy(outermost, (module) => surfaceSite(context, module))].flatMap(([site, modules]) => {
    const judged = modules.filter((module) => context.atModule(module).on);
    if (judged.length === 0) return [];
    const shared = open.filter((module) => surfaceSite(context, module) === site);
    return shared.every((module) => dead.has(module))
      ? [everyInstance(context, site, judged)]
      : judged.map((module) => oneInstance(context, module));
  });
};

interface Use {
  from: ModuleView | undefined;
  to: ModuleView | undefined;
}

const usesIn = ({ model, verdicts, project }: Context): Use[] =>
  project.files.flatMap((file) => {
    const named = model.isTest(file.path)
      ? (verdicts.reach(file.path) ?? []).filter((grant) => grant.declared !== undefined)
      : undefined;
    return file.imports
      .flatMap((edge) => [edge.to, ...(edge.via === undefined ? [] : [edge.via])])
      .filter((to) => !named || named.some((grant) => grant.files.has(to)))
      .map((to) => ({ from: model.moduleOf(file.path), to: model.moduleOf(to) }));
  });

const usesOutside = ({ model, verdicts }: Context): Use[] =>
  model.modules
    .filter((module) => isPublic(model, module, verdicts.exposes(module)))
    .flatMap((module) => {
      const named = verdicts.exposes(module).kind === 'all' ? [] : [...verdicts.surface(module)];
      return [module, ...named.map(model.moduleOf)].map((to) => ({ from: undefined, to }));
    });

const isOpen = ({ verdicts }: Context, module: ModuleView): boolean =>
  !module.test && verdicts.exposes(module).kind === 'all';

const isImported = (uses: readonly Use[], module: ModuleView): boolean =>
  uses.some(({ from, to }) => within(to, module) && !within(from, module));

const declaration = (module: ModuleView): string => `${module.parent!.archetype}.${module.name}`;

const surfaceSite = ({ config }: Context, module: ModuleView): string =>
  archetypeOf(config, module)?.name ?? declaration(module);

const everyInstance = ({ config }: Context, site: string, modules: readonly ModuleView[]): Finding =>
  unused(
    config,
    site,
    `${site} is open, but nothing outside ${modules.map(titleOf).join(', ')} imports it. Remove the module, write public: true on it if something outside the project uses it, or write exposes: [] if nothing is meant to import it.`,
    { kind: 'unimported', declaredIn: site, layer: 'production', modules: modules.map((module) => module.id) },
  );

const oneInstance = ({ config }: Context, module: ModuleView): Finding =>
  unused(
    config,
    `${declaration(module)}:${module.id}`,
    `${declaration(module)} holds ${module.id}, but nothing outside ${module.id} imports it. Remove ${module.id}, or import it where it is needed.`,
    { kind: 'unimported', declaredIn: declaration(module), layer: 'production', modules: [module.id] },
  );
