import type { Delta } from '../../domain/rules/diff.ts';
import type { Finding } from '../../domain/rules/rule.ts';

export const marked = (delta: Delta): [Finding, string][] => [
  ...delta.added.map((finding): [Finding, string] => [finding, `new: ${line(finding)}`]),
  ...delta.worsened.map((finding): [Finding, string] => [finding, `worse (was ${finding.was}): ${line(finding)}`]),
  ...delta.loosened.map((finding): [Finding, string] => [
    finding,
    `loosened: ${line(finding)} (${finding.rule} ${finding.loosened!.change} at ${finding.loosened!.module})`,
  ]),
];

export const diffSummary = (delta: Delta): string =>
  `${count(delta.added.length, 'new finding')}, ${delta.worsened.length} worsened, ${delta.resolved.length} resolved` +
  (delta.loosened.length > 0 ? `, ${delta.loosened.length} loosened.` : '.');

export const line = (finding: Finding): string =>
  escaped(`${finding.file}:${finding.line} [${finding.rule}] ${finding.message}`);

export const escaped = (text: string): string =>
  text.replaceAll(/[\p{Cc}\u2028\u2029]/gu, (char) =>
    JSON.stringify(char).length === 4
      ? JSON.stringify(char).slice(1, -1)
      : `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );

export const count = (n: number, noun: string): string => `${n} ${noun}${n === 1 ? '' : 's'}`;
