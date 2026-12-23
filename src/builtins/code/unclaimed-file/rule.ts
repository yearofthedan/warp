import type { ConfigData } from '../../../domain/config/data.ts';
import { archetypeOf, globRegex, type ModuleView } from '../../../domain/model/resolve.ts';
import type { Finding, ProjectRule } from '../../../domain/rules/rule.ts';

export const unclaimedFile: ProjectRule = {
  id: 'unclaimed-file',
  scope: 'project',
  check: ({ config, model, atModule }) =>
    model.modules.flatMap((module) =>
      atModule(module).on
        ? module.looseFiles.map((file): Finding => ({
            rule: 'unclaimed-file',
            key: `unclaimed-file:${file}`,
            file,
            line: 1,
            value: 1,
            message:
              `${file} is in no module of ${module.parent ? `${module.id} (${module.archetype})` : 'the root'}, so nothing says what it may import. ` +
              advice(config, module, file),
          }))
        : [],
    ),
};

const advice = (config: ConfigData, module: ModuleView, file: string): string => {
  const inherited = module.parent
    ? undefined
    : archetypeOf(config, module)!.modules.find(
        (line) => line.kind === 'test' && line.inherited && line.patterns.some((at) => globRegex(at).test(file)),
      );
  if (!inherited)
    return `Add a files module to ${module.archetype} that matches it, or move it into a module's folder.`;
  return (
    `root.${inherited.name} is inherited, so it covers only tests in the folders of the modules below the root. ` +
    'Move this test into the folder of the module it tests, or add a test module to root.test.modules that matches it and names what it tests in of.'
  );
};
