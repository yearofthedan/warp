import type { Report } from './report.ts';
import { docsLines } from './reporter.ts';
import { diffSummary, line, marked } from './lines.ts';

export const shownFindings = 20;
export const shownChars = 500;

export const agentContext = (report: Report): string => {
  const body =
    report.mode === 'diff'
      ? [
          'New or worse architecture fitness findings. Address them if this edit caused them:',
          ...shown(marked(report.delta).map(([, text]) => text)),
          '',
          diffSummary(report.delta),
        ]
      : ['Architecture fitness findings:', ...shown(report.findings.map(line))];
  return [...body, ...docsLines(report)].join('\n');
};

const shown = (lines: string[]): string[] => [
  ...lines.slice(0, shownFindings).map(clipped),
  ...(lines.length > shownFindings ? [`...and ${lines.length - shownFindings} more, not shown here.`] : []),
];

const clipped = (text: string): string => (text.length > shownChars ? `${text.slice(0, shownChars)}...` : text);
