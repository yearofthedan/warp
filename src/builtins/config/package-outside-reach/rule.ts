import { listsPackage } from '../../packages.ts';
import { place } from '../../place.ts';
import type { ConfigData, DirModuleData } from '../../../domain/config/data.ts';
import { sitesOf } from '../../../domain/fixes/fixes.ts';
import { packageText } from '../../../domain/config/text.ts';
import type { Grant } from '../../../domain/model/reach.ts';
import { ancestors, archetypeOf, declarationOf, type Model, type ModuleView } from '../../../domain/model/resolve.ts';
import { sentence } from '../../advice.ts';
import type { ExternalImport } from '../../../domain/facts/facts.ts';
import { type Finding, noOptions, type ProjectRule } from '../../../domain/rules/rule.ts';

const id = 'package-outside-reach';

export const packageOutsideReach: ProjectRule = {
  id,
  scope: 'project',
  parseOptions: noOptions,
  check: ({ config, model, verdicts, project, atFile }) =>
    project.files.flatMap((file) => {
      const reach = verdicts.reach(file.path);
      if (!reach || !atFile(file.path).on) return [];
      const packages = reach.filter((grant) => grant.package !== undefined);
      const byPackage = Map.groupBy(file.externals, (external) => external.package);
      return [...byPackage].flatMap(([name, edges]) => {
        const outside = edges.filter((edge) => !packages.some((grant) => listsPackage(grant.package!, edge)));
        return outside.length === 0 ? [] : [refused(config, model, file.path, name, outside, packages)];
      });
    }),
};

const refused = (
  config: ConfigData,
  model: Model,
  from: string,
  name: string,
  edges: ExternalImport[],
  packages: readonly Grant[],
): Finding => {
  const module = model.moduleOf(from)!;
  const owner = module.name ?? module.id;
  const names = [...new Set(edges.flatMap((edge) => edge.names))];
  const specifiers = [...new Set(edges.map((edge) => edge.specifier))];
  const imports = edges.every((edge) => edge.typeOnly) ? 'imports types from' : 'imports';
  const site = sitesOf(config, model, from)[0];
  const fences = fencesShut(config, module, name, model.isTest(from));
  const where = sentence([...fences, site?.label ?? 'its dependencies']);
  const listed = new Set(packages.map((grant) => grant.ref)).size;
  const more = listed > 0 ? ` (+${listed} more in reach)` : '';
  return {
    rule: id,
    key: `${id}:${from}->${name}`,
    file: from,
    line: edges[0]!.line,
    value: Math.max(1, names.length),
    message:
      `${from} (${place(model, from, module)}) ${imports} ${specifiers.join(', ')}, a package outside ${owner}'s reach. ` +
      'Move the code that needs it into a module that may import it. ' +
      `If the dependency is intended, add ${packageText(name)} to ${where}.${more}`,
    details: { from: module.id, package: name, edges },
  };
};

const fencesShut = (config: ConfigData, module: ModuleView, name: string, tests: boolean): string[] =>
  [...ancestors(module)]
    .filter((holder) => archetypeOf(config, holder)?.fence && !letsOut(config, holder, name, tests))
    .map((holder) => `${holder.archetype}.${tests ? 'test.dependencies' : 'dependencies'}`)
    .reverse();

const letsOut = (config: ConfigData, holder: ModuleView, name: string, tests: boolean): boolean => {
  const declared = declarationOf(config, holder) as DirModuleData;
  const entries = [
    ...declared.using,
    ...(tests
      ? [...Object.values(declared.testInputs ?? {}), ...Object.values(declared.testGroupInputs ?? {}).flat()]
      : []),
  ];
  return entries.some((ref) => ref.kind === 'package' && listsPackage(ref.pattern, { package: name, specifier: name }));
};
