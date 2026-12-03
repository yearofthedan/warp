import type { Delta } from '../../domain/rules/diff.ts';
import type { Finding } from '../../domain/rules/rule.ts';

export type Report = { mode: 'check'; findings: Finding[] } | { mode: 'diff'; delta: Delta };

export const failing = (report: Report): Finding[] =>
  report.mode === 'check' ? report.findings : [...report.delta.added, ...report.delta.worsened];
