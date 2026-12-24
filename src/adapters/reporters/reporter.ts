import type { Finding } from '../../domain/rules/rule.ts';
import { failing, type Report } from './report.ts';

export interface ReportContext {
  toolVersion: string;
  projectPath: string;
}

export interface Reporter {
  id: string;
  render: (report: Report, context: ReportContext) => string;
  renderFailure?: (problem: string) => string;
  failureExitCode?: number;
}

export const unavailable = (problem: string): string =>
  `Warp architecture feedback is unavailable, so edits are not checked: ${problem}`;

export const actionable = (report: Report): Finding[] =>
  report.mode === 'check' ? report.findings : [...failing(report), ...report.delta.loosened];

export const docsLines = (report: Report): string[] => {
  const docs = ruleDocs(actionable(report));
  return docs.length === 0 ? [] : ['', 'Rule docs:', ...docs.map(([rule, url]) => `- ${rule}: ${url}`)];
};

export const ruleDocs = (findings: Finding[]): [string, string][] => [
  ...new Map(findings.flatMap((finding): [string, string][] => (finding.docs ? [[finding.rule, finding.docs]] : []))),
];
