import { execFileSync } from 'node:child_process';

export const runGit = (cwd: string, args: readonly string[], input = ''): Buffer =>
  execFileSync('git', args, { cwd, input, maxBuffer: Number.POSITIVE_INFINITY, stdio: 'pipe' });
