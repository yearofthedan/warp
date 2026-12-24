import { sentence } from '../../advice.ts';
import type { ModuleView } from '../../../domain/model/resolve.ts';
import { type Finding, noOptions, type ProjectContext, type ProjectRule } from '../../../domain/rules/rule.ts';

const id = 'undeclared-public-surface';

export const undeclaredPublicSurface: ProjectRule = {
  id,
  scope: 'project',
  parseOptions: noOptions,
  check: (context) => {
    const undeclared = context.model.modules.filter(
      (module) => isUndeclared(context, module) && context.atModule(module).on,
    );
    return [...Map.groupBy(undeclared, (module) => module.archetype!)].map(([declaredIn, modules]) =>
      finding(context.config.file, declaredIn, modules),
    );
  },
};

const isUndeclared = ({ verdicts }: ProjectContext<object>, module: ModuleView): boolean =>
  module.kind === 'dir' &&
  module.public === true &&
  verdicts.exposes(module).kind === 'all' &&
  verdicts.surface(module).size > 0;

const finding = (file: string, declaredIn: string, holders: readonly ModuleView[]): Finding => {
  const modules = holders.map((module) => module.id);
  return {
    rule: id,
    key: `${id}:${declaredIn}`,
    file,
    line: 1,
    value: 1,
    message:
      `${declaredIn} doesn't say which of its files are used from outside the project, ` +
      `so public: true on ${sentence(modules)} counts every export there as used. Name those files with exposes or entry.`,
    details: { declaredIn, modules },
  };
};
