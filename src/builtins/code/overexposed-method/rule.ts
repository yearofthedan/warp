import type { Finding, ProjectRule } from '../../../domain/rules/rule.ts';
import {
  methodDefaults,
  methodExportOptions,
  methodOptions,
  type MethodOptions,
  methodsUnusedOutside,
  type UnusedMethod,
} from '../../methodUse.ts';

const id = 'overexposed-method';

export const overexposedMethod: ProjectRule<MethodOptions> = {
  id,
  scope: 'project',
  defaults: methodDefaults,
  exportOptions: methodExportOptions,
  parseOptions: methodOptions,
  check: (context) =>
    methodsUnusedOutside(context)
      .filter(({ calledBy }) => calledBy === 'own-class')
      .map(finding),
};

const finding = ({ path, cls, method, isOverridden }: UnusedMethod): Finding => {
  const { name, line, declaredBy } = method;
  const [also, access] = isOverridden ? [', and a subclass overrides it', 'protected'] : ['', 'private'];
  const elsewhere = declaredBy ? `, and take it off the type ${cls.name} extends or implements` : '';
  return {
    rule: id,
    key: `${id}:${path}:${cls.name}#${name}`,
    file: path,
    line,
    value: 1,
    message: `${cls.name}.${name} in ${path} is public, but only ${cls.name} itself calls it${also}. Make it ${access}${elsewhere}.`,
    details: { class: cls.name, name },
  };
};
