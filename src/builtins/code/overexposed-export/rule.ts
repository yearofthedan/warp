import { type Finding, noOptions, type ProjectRule } from '../../../domain/rules/rule.ts';
import { exportsUnusedOutside, type UnusedExport } from '../../exportUse.ts';

const id = 'overexposed-export';

export const overexposedExport: ProjectRule = {
  id,
  scope: 'project',
  parseOptions: noOptions,
  check: (context) =>
    exportsUnusedOutside(context)
      .filter(({ usedBy }) => usedBy === 'own-file')
      .map(finding),
};

const finding = ({ path, name: { name, line } }: UnusedExport): Finding => ({
  rule: id,
  key: `${id}:${path}#${name}`,
  file: path,
  line,
  value: 1,
  message: `${path} exports ${name}, but only ${path} uses it. Stop exporting it.`,
  details: { name },
});
