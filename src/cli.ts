#!/usr/bin/env node
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { diskFolders } from './adapters/disk/folders.ts';
import { typescriptAnalyzer } from './adapters/typescript/project.ts';
import { type Adapters, modelProject, type ProjectCheck, projectCheck } from './app/check.ts';
import { type ConfigLines, placeProblems } from './app/configLines.ts';
import { factsStore } from './adapters/git/factsStore.ts';
import { failures } from './app/failures.ts';
import { diffProject, parseRange } from './app/diff.ts';
import { documented, warp } from './builtins/index.ts';
import { findConfig, parseConfig, yamlConfig } from './adapters/config/loadConfig.ts';
import { askedVersion } from './adapters/package/askedVersion.ts';
import { toolDigest } from './adapters/git/toolDigest.ts';
import { gitDirCache } from './adapters/git/cache.ts';
import { gitRepository, projectPathOf } from './adapters/git/repository.ts';
import type { ConfigData } from './domain/config/data.ts';
import { anyRuleOn, rulesOf } from './domain/settings/settings.ts';
import { loadConfig } from './app/load.ts';
import { versionProblem } from './app/versionProblem.ts';
import { ConfigError } from './domain/errors/configError.ts';
import type { Rule } from './domain/rules/rule.ts';
import { reporters } from './adapters/reporters/index.ts';
import { modelJson, modelText } from './adapters/reporters/model.ts';
import { failing, type Report } from './adapters/reporters/report.ts';

const usage = `usage:
  warp check [--config <file>] [--threads <n>] [--reporter <name>] [--fail]
  warp diff <base>[..<head> | ...<head>] [--since-last-run] [--config <file>] [--threads <n>] [--reporter <name>] [--fail]
  warp model [--config <file>] [--threads <n>] [--rules] [--json]

check   reports every finding in the working tree.
diff    reports findings that are new or worse at <head> than at <base>, and those a loosened rule setting hides.
        Without <head>, compares the working tree.
        <base>...<head> compares from where <head> left <base>, as git does.
        With --since-last-run, compares the working tree with the last such run, or with <base> if there is none.
model   prints the modules the config finds, their descriptions, and which module each file is in.

--config          path to the config file (default: warp.yaml)
--reporter        ${[...reporters.keys()].join(', ')} (default: text)
--since-last-run  with diff, compare with the last diff run that had this flag
--threads         how many threads read files (default: 1); more can speed up a full check of a big project, but each uses more memory
--fail            exit 1 when there are findings (check) or new or worse findings (diff)
--rules           with model, list each module's rule settings that differ from the defaults
--json            print the model as JSON, with every module's resolved rule settings`;

type Options = {
  config?: string;
  reporter: string;
  fail: boolean;
  'since-last-run': boolean;
  threads: string;
};
type Produce = (root: string, project: ProjectCheck, resolved: Resolved) => Report;

interface Resolved {
  root: string;
  config: ConfigData;
  rules: Rule[];
  lines: ConfigLines;
  digest: string;
  compile(raw: unknown): ConfigData;
}

let toolHash: string | undefined;
const tool = (): string => (toolHash ??= toolDigest());

const adaptersAt = (root: string, threads: number): Adapters => {
  const adapters = { analyzer: typescriptAnalyzer(threads), foldersAt: diskFolders };
  try {
    return { ...adapters, facts: factsStore(gitDirCache(root), tool(), gitRepository(root).projectPath()) };
  } catch {
    return adapters;
  }
};

const main = async (argv: string[]): Promise<number> => {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      config: { type: 'string' },
      rules: { type: 'boolean', default: false },
      reporter: { type: 'string', default: 'text' },
      fail: { type: 'boolean', default: false },
      'since-last-run': { type: 'boolean', default: false },
      threads: { type: 'string', default: '1' },
      json: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  const [command, ...args] = positionals;
  if (values.help) return help(0);
  if (command === 'check' && args.length === 0)
    return run(values, (root, project) => ({ mode: 'check', findings: project.check(root) }));
  if (command === 'diff' && args.length === 1)
    return run(values, (root, project, resolved) => ({
      mode: 'diff',
      delta: delta(args[0], root, project, resolved, values['since-last-run']),
    }));
  if (command === 'model' && args.length === 0) return printModel(values);
  return help(2);
};

const help = (code: number): number => {
  (code === 0 ? console.log : console.error)(usage);
  return code;
};

const resolveConfig = async (options: Omit<Options, 'reporter' | 'fail' | 'since-last-run'>): Promise<Resolved> => {
  const configFile = realpathSync(options.config ? resolve(options.config) : findConfig(process.cwd()));
  const root = dirname(configFile);
  requireAskedVersion(root);
  const source = yamlConfig(configFile);
  const loaded = await loadConfig(source, { builtins: documented(warp, version()) });
  for (const tsconfig of loaded.config.tsconfig.filter((path) => !existsSync(join(root, path))))
    throw new ConfigError(
      placeProblems(
        loaded.lines,
        source.file,
        `tsconfig: no ${tsconfig} beside ${source.file}; add it, or list the project's tsconfig files under tsconfig`,
      ),
    );
  return { root, ...loaded };
};

const requireAskedVersion = (root: string): void => {
  const asked = askedVersion(root);
  const problem = versionProblem(version(), asked && { ...asked, file: relative(process.cwd(), asked.file) });
  if (problem) throw new Error(problem);
};

const threadsOf = ({ threads }: Pick<Options, 'threads'>): number => {
  if (!/^[1-9]\d*$/.test(threads))
    throw new Error(`--threads takes a whole number of 1 or more, not ${threads || "''"}`);
  return Number(threads);
};

const checkOf = ({ root, config, rules, lines }: Resolved, options: Options): ProjectCheck =>
  projectCheck(adaptersAt(root, threadsOf(options)), config, { rules, lines });

const run = async (options: Options, produce: Produce): Promise<number> => {
  const reporter = reporters.get(options.reporter);
  if (!reporter)
    throw new Error(`no reporter called ${options.reporter}: use one of ${[...reporters.keys()].join(', ')}`);
  try {
    const resolved = await resolveConfig(options);
    if (!anyRuleOn(resolved.config)) console.error(nothingOn(resolved.config.file));
    const report = placed(resolved, () => produce(resolved.root, checkOf(resolved, options), resolved));
    const output = reporter.render(report, { toolVersion: version(), projectPath: projectPathOf(resolved.root) });
    if (output) console.log(output);
    if (reporter.renderFailure) lastFailure().forget();
    return options.fail && failing(report).length > 0 ? 1 : 0;
  } catch (error) {
    const code = failed(error, reporter.failureExitCode);
    const problem = describe(error);
    if (!reporter.renderFailure || !lastFailure().isNew(problem)) return code;
    console.log(reporter.renderFailure(problem));
    return 0;
  }
};

const placed = <T>({ lines, config }: Resolved, run: () => T): T => {
  try {
    return run();
  } catch (error) {
    if (error instanceof ConfigError) throw new ConfigError(placeProblems(lines, config.file, error.message));
    throw error;
  }
};

const nothingOn = (file: string) =>
  `No rules are on, so nothing was checked. Turn some on in ${file}: project: { ruleset: [warp:boundaries, warp:cohesion, warp:coupling] }`;

const failureCache = () => {
  try {
    return gitDirCache<string>(process.cwd());
  } catch {
    return undefined;
  }
};

const lastFailure = () => failures(failureCache(), tool());

type ModelOptions = Omit<Options, 'reporter' | 'fail' | 'since-last-run'> & { json: boolean; rules: boolean };

const printModel = async (options: ModelOptions): Promise<number> => {
  try {
    const resolved = await resolveConfig(options);
    const { root, config, rules } = resolved;
    const { model } = placed(resolved, () => modelProject(adaptersAt(root, threadsOf(options)), root, config));
    const settings = rulesOf(config, model, rules);
    console.log(options.json ? modelJson(model, settings) : modelText(model, options.rules ? settings : undefined));
    return 0;
  } catch (error) {
    return failed(error);
  }
};

const delta = (range: string, root: string, project: ProjectCheck, resolved: Resolved, sinceLastRun: boolean) =>
  diffProject(
    {
      range: parseRange(range),
      root,
      project,
      configDigest: resolved.digest,
      toolDigest: tool(),
      sinceLastRun,
      baseConfig: baseConfigOf(resolved),
    },
    { repository: gitRepository(root), cache: gitDirCache(root) },
  );

const baseConfigOf = ({ config, compile }: Resolved) => ({
  file: config.file,
  parse: (text: string) => {
    try {
      return compile(parseConfig(text, config.file).raw);
    } catch {
      return undefined;
    }
  },
});

const version = (): string => JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

const describe = (error: unknown): string =>
  error instanceof ConfigError
    ? `warp config: ${error.message}`
    : error instanceof Error
      ? error.message
      : String(error);

const failed = (error: unknown, exitCode = 2): number => {
  console.error(describe(error));
  return exitCode;
};

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  process.exitCode = failed(error);
}
