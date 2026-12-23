import { listsPackage } from '../../packages.ts';
import type { RefData } from '../../../domain/config/data.ts';
import { packageText, show } from '../../../domain/config/text.ts';
import type { Grant } from '../../../domain/model/reach.ts';
import { declarationOf, type ModuleView } from '../../../domain/model/resolve.ts';
import { type Finding, noOptions, type ProjectContext, type ProjectRule } from '../../../domain/rules/rule.ts';

const id = 'wildcard-package';

const everything: Record<string, string> = { 'npm:*': 'any npm package', 'node:*': 'any Node.js built-in' };

interface Glob {
  ref: RefData;
  declaredIn: string;
  holders: ModuleView[];
}

type Context = Pick<ProjectContext<object>, 'config' | 'model' | 'verdicts' | 'project' | 'atModule'>;

export const wildcardPackage: ProjectRule = {
  id,
  scope: 'project',
  parseOptions: noOptions,
  check: (context) =>
    globs(context)
      .filter(({ holders }) => holders.some((holder) => context.atModule(holder).on))
      .flatMap((glob) => {
        const packages = usedThrough(context, glob.ref);
        return packages.length === 0 ? [] : [finding(context.config.file, glob, packages)];
      }),
};

const globs = ({ config, model }: Context): Glob[] =>
  Object.values(config.archetypes).flatMap((archetype) => [
    ...archetype.modules.flatMap((module) => {
      const holders = model.modules.filter((view) => declarationOf(config, view) === module);
      return module.using
        .filter((ref) => ref.group === undefined && show(ref) in everything)
        .map((ref) => ({ ref, declaredIn: `${archetype.name}.${module.name}.dependencies`, holders }));
    }),
    ...(archetype.groups ?? []).flatMap((group) =>
      group.refs
        .filter((ref) => show(ref) in everything)
        .map((ref) => ({
          ref,
          declaredIn: group.at,
          holders: model.modules.filter((view) => declarationOf(config, view)?.using.includes(ref)),
        })),
    ),
  ]);

const usedThrough = ({ project, model, verdicts }: Context, ref: RefData): string[] => {
  const packages = new Set<string>();
  for (const file of project.files) {
    if (model.isTest(file.path)) continue;
    const grant = verdicts.reach(file.path)?.find((candidate) => grants(candidate, ref));
    if (!grant) continue;
    for (const external of file.externals) {
      if (listsPackage(grant.package!, external)) packages.add(packageText(external.package));
    }
  }
  return [...packages].sort();
};

const grants = (grant: Grant, ref: RefData): boolean => grant.declared === ref || grant.via?.includes(ref) === true;

const finding = (file: string, { ref, declaredIn }: Glob, packages: readonly string[]): Finding => {
  const glob = show(ref);
  return {
    rule: id,
    key: `${id}:${declaredIn}->${glob}`,
    file,
    line: 1,
    value: packages.length,
    message:
      `${declaredIn} names ${glob}, which grants ${everything[glob]}. ` +
      `Name the ones its files import instead: ${packages.join(', ')}.`,
    details: { declaredIn, glob, packages },
  };
};
