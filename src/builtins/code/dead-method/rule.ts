import type { Finding, ProjectRule } from '../../../domain/rules/rule.ts';
import {
  type CalledBy,
  methodDefaults,
  methodExportOptions,
  methodOptions,
  type MethodOptions,
  methodsUnusedOutside,
  type UnusedMethod,
} from '../../methodUse.ts';

const id = 'dead-method';

export const deadMethod: ProjectRule<MethodOptions> = {
  id,
  scope: 'project',
  defaults: methodDefaults,
  exportOptions: methodExportOptions,
  parseOptions: methodOptions,
  check: (context) =>
    methodsUnusedOutside(context).flatMap((found) =>
      found.calledBy === 'own-class' ? [] : [finding(found, found.calledBy)],
    ),
};

type DeadBecause = Exclude<CalledBy, 'own-class'>;

const advice: Record<DeadBecause, [why: string, fix: string]> = {
  nothing: ['nothing calls it', 'Call it where it is meant to be used, or delete it'],
  tests: ['only tests call it', 'Delete it with its tests'],
};

const finding = ({ path, cls, method }: UnusedMethod, calledBy: DeadBecause): Finding => {
  const { name, line, declaredBy } = method;
  const [why, fix] = advice[calledBy];
  const type = `the type ${cls.name} extends or implements`;
  const elsewhere = declaredBy ? (calledBy === 'nothing' ? ` here and from ${type}` : `, and take it off ${type}`) : '';
  return {
    rule: id,
    key: `${id}:${path}:${cls.name}#${name}`,
    file: path,
    line,
    value: 1,
    message: `${cls.name}.${name} in ${path} is public, but ${why}. ${fix}${elsewhere}.`,
    details: { class: cls.name, name, calledBy },
  };
};
