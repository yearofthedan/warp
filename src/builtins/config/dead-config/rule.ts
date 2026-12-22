import { noOptions, type ProjectRule } from '../../../domain/rules/rule.ts';
import { holding, id } from './declarations.ts';
import { emptyModules } from './empty.ts';
import { unusedGrants } from './grants.ts';
import { redundantSurfaces, unusedSurfaces } from './surfaces.ts';
import { unimportedModules } from './unimported.ts';

export const deadConfig: ProjectRule = {
  id,
  scope: 'project',
  parseOptions: noOptions,
  check: (project) => {
    const context = { ...project, held: holding(project) };
    return [
      ...unusedGrants(context),
      ...unusedSurfaces(context),
      ...redundantSurfaces(context),
      ...unimportedModules(context),
      ...emptyModules(context),
    ];
  },
};
