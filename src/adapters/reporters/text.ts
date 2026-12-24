import type { Delta } from '../../domain/rules/diff.ts';
import type { Finding } from '../../domain/rules/rule.ts';
import { count, diffSummary, escaped, line, marked } from './lines.ts';
import { docsLines, type Reporter } from './reporter.ts';

export const textReporter: Reporter = {
  id: 'text',
  render: (report) =>
    report.mode === 'check' ? checkText(report.findings, docsLines(report)) : diffText(report.delta, docsLines(report)),
};

const checkText = (findings: Finding[], docs: string[]): string =>
  findings.length === 0
    ? 'No findings.'
    : [
        ...findings.flatMap((finding) => [line(finding), ...useLines(finding)]),
        '',
        'By rule and module:',
        ...summary(findings),
        ...docs,
        '',
        count(findings.length, 'finding'),
      ].join('\n');

const summary = (findings: Finding[]): string[] => {
  const groups = Map.groupBy(findings, (finding) => `${finding.rule}\t${finding.module ?? finding.file}`);
  const rows = [...groups]
    .map(([group, members]) => [...group.split('\t').map(escaped), String(members.length)] as const)
    .toSorted(([rule, module, n], [otherRule, otherModule, other]) => {
      const byCount = Number(other) - Number(n);
      return byCount || rule.localeCompare(otherRule) || module.localeCompare(otherModule);
    });
  const width = (column: 0 | 1 | 2) => Math.max(...rows.map((row) => row[column].length));
  return rows.map(
    ([rule, module, n]) => `  ${rule.padEnd(width(0))}  ${module.padEnd(width(1))}  ${n.padStart(width(2))}`,
  );
};

const diffText = (delta: Delta, docs: string[]): string => {
  const lines = marked(delta).flatMap(([finding, text]) => [text, ...useLines(finding)]);
  return [...lines, ...docs, ...(lines.length > 0 ? [''] : []), diffSummary(delta)].join('\n');
};

const shownModules = 10;
const shownUses = 3;

const useLines = ({ uses = [] }: Finding): string[] => [
  ...uses.slice(0, shownModules).map(({ module, sites }) => {
    const places = sites.slice(0, shownUses).map(({ file, line }) => `${file}:${line}`);
    const more = sites.length > shownUses ? ` and ${sites.length - shownUses} more` : '';
    return escaped(`  ${module}: ${places.join(', ')}${more}`);
  }),
  ...(uses.length > shownModules ? [`  and ${count(uses.length - shownModules, 'more module')}`] : []),
];
