import { type Finding, noOptions, type ProjectRule } from '../../../domain/rules/rule.ts';
import { exportsUnusedOutside, type UnusedExport, type UsedBy } from '../../exportUse.ts';

const id = 'dead-export';

export const deadExport: ProjectRule = {
  id,
  scope: 'project',
  parseOptions: noOptions,
  check: (context) =>
    exportsUnusedOutside(context).flatMap((found) =>
      found.usedBy === 'own-file' ? [] : [finding(found, found.usedBy)],
    ),
};

type DeadBecause = Exclude<UsedBy, 'own-file'>;

const advice: Record<DeadBecause, string> = {
  nothing: 'nothing uses it. Delete it.',
  tests: 'only tests use it. Delete it with its tests, or move it to test code if it is a test helper.',
};

const finding = ({ path, name: { name, line } }: UnusedExport, usedBy: DeadBecause): Finding => ({
  rule: id,
  key: `${id}:${path}#${name}`,
  file: path,
  line,
  value: 1,
  message: `${path} exports ${name}, but ${advice[usedBy]}`,
  details: { name, usedBy },
});
