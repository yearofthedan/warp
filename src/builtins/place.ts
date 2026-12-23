import { kindName } from '../domain/config/text.ts';
import type { Model, ModuleView } from '../domain/model/resolve.ts';

export const place = (model: Model, file: string, module: ModuleView = model.moduleOf(file)!): string => {
  if (!module.parent) return 'in no module';
  if (module.kind !== 'dir') {
    const role = module.kind === 'test' ? 'test module ' : '';
    return `${role}${module.name} of ${described(module.parent)}`;
  }
  const role = module.looseFiles.includes(file) ? 'loose in ' : '';
  return `${role}${described(module)}`;
};

export const titleOf = (module: ModuleView): string => (module.parent ? module.id : 'the project');

const described = (module: ModuleView): string =>
  module.parent ? `${kindName(module.archetype!)} ${module.id}` : titleOf(module);
