import { execFileSync, spawnSync } from 'node:child_process';
import { globSync, readFileSync, rmSync } from 'node:fs';
import config from '../stryker.changed.config.mjs';

const lowestScore = 80;
const uncaughtAllowedAtAnyScore = 1;
const [, , base] = process.argv;

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 2 ** 28 });
const succeeds = (...args) => spawnSync('git', args).status === 0;

const startOfChange = () => {
  const fork = spawnSync('git', ['merge-base', base, 'HEAD'], { encoding: 'utf8' });
  return fork.status === 0 ? fork.stdout.trim() : base;
};

const changedRanges = (diff) => {
  let file;
  return diff.split('\n').flatMap((line) => {
    if (line.startsWith('+++ ')) file = line.slice('+++ b/'.length);
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    const [start, length] = hunk ? [Number(hunk[1]), Number(hunk[2] ?? 1)] : [0, 0];
    return length > 0 ? [{ file, range: `${file}:${start}-${start + length - 1}` }] : [];
  });
};

const newFiles = () =>
  git('ls-files', '--others', '--exclude-standard', '-z')
    .split('\0')
    .map((file) => ({ file, range: file }));

const mutatedFiles = () => {
  const included = config.mutate.filter((pattern) => !pattern.startsWith('!'));
  const excluded = config.mutate.filter((pattern) => pattern.startsWith('!')).map((pattern) => pattern.slice(1));
  return new Set(globSync(included, { exclude: excluded }));
};

const changedLines = () => {
  const mutated = mutatedFiles();
  const diff = git(
    'diff',
    '-U0',
    '-M',
    '--no-ext-diff',
    '--no-color',
    '--src-prefix=a/',
    '--dst-prefix=b/',
    startOfChange(),
  );
  return [...changedRanges(diff), ...newFiles()].filter(({ file }) => mutated.has(file));
};

const mutate = (ranges) => {
  const report = config.jsonReporter.fileName;
  rmSync(report, { force: true });
  const run = spawnSync('stryker', ['run', 'stryker.changed.config.mjs', '--mutate', ranges.join(',')], {
    stdio: 'inherit',
  });
  if (run.status !== 0) {
    console.error('error: Stryker did not finish, so the changed lines are untested.');
    process.exit(1);
  }
  return Object.values(JSON.parse(readFileSync(report, 'utf8')).files).flatMap(({ mutants }) => mutants);
};

const judge = (mutants) => {
  const count = (...statuses) => mutants.filter(({ status }) => statuses.includes(status)).length;
  const caught = count('Killed', 'Timeout');
  const uncaught = count('Survived', 'NoCoverage');
  const total = caught + uncaught;
  if (total === 0) return console.log(`The lines changed since ${base} hold no mutants.`);
  const score = (100 * caught) / total;
  console.log(`The unit tests catch ${caught} of ${total} mutants on the lines changed since ${base}.`);
  if (score >= lowestScore || uncaught <= uncaughtAllowedAtAnyScore) return;
  console.error(`error: ${score.toFixed(1)}% is under ${lowestScore}%. Test what the mutants above change.`);
  process.exitCode = 1;
};

if (!succeeds('rev-parse', '-q', '--verify', `${base}^{commit}`)) {
  console.error(`error: ${base} is not readable. Fetch it, then try again.`);
  process.exit(1);
}

const changed = changedLines();
if (changed.length === 0) console.log(`No line Stryker mutates has changed since ${base}.`);
else judge(mutate(changed.map(({ range }) => range)));
