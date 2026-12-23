import type { AskedVersion } from './ports.ts';

export const versionProblem = (running: string, asked: AskedVersion | undefined): string | undefined =>
  asked && !mayRun(running, asked.version)
    ? `warp ${running} is running, but ${asked.file} asks for ${asked.version}. Run your package manager's install, then run the project's own warp, for example \`pnpm exec warp\` or \`npx warp\`.`
    : undefined;

const mayRun = (running: string, asked: string): boolean => {
  if (/^\d+\.\d+\.\d+(-[\w.-]+)?$/.test(asked)) return running === asked;
  const lowest = plainVersion(asked.slice(1));
  const actual = plainVersion(running);
  if (!/^[\^~]/.test(asked) || !lowest || !actual) return true;
  const fixed = asked.startsWith('~') ? 2 : lowest.findIndex((part) => part > 0) + 1;
  const differs = actual.findIndex((part, index) => part !== lowest[index]);
  return differs === -1 || (differs >= fixed && actual[differs]! > lowest[differs]!);
};

const plainVersion = (text: string): number[] | undefined =>
  /^\d+\.\d+\.\d+$/.test(text) ? text.split('.').map(Number) : undefined;
