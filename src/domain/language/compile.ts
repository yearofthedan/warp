import { ConfigError } from '../errors/configError.ts';
import type { ArchetypeData, ConfigData } from '../config/data.ts';
import { defined, type Fail, isName, isRecord } from './shared/shared.ts';
import { checkReferences } from './checks/references.ts';
import { checkInheritance, inheritance } from './checks/inheritance.ts';
import { checkInputs, markTests } from './checks/requirements.ts';
import { type Check, toRules } from './rulesets/rules.ts';
import { rulesets as namedRulesets } from './rulesets/rulesets.ts';
import { parseStructure } from './structure/structure.ts';

interface CompileOptions {
  file?: string;
  plugins?: readonly string[];
  rulesets?: Readonly<Record<string, unknown>>;
  ruleIds?: ReadonlySet<string> | undefined;
  renamed?: Check['renamed'];
  options?: Check['options'];
  moduleOptions?: Check['moduleOptions'];
  exportOptions?: Check['exportOptions'];
}

const keys = ['project', 'archetypes', 'rulesets', 'plugins', 'tsconfig'];

export const compileConfig = (
  raw: unknown,
  {
    file = 'warp.yaml',
    plugins = [],
    rulesets = {},
    ruleIds,
    renamed,
    options = {},
    moduleOptions = {},
    exportOptions = {},
  }: CompileOptions = {},
): ConfigData => {
  const errors: string[] = [];
  const fail: Fail = (message) => {
    if (!errors.includes(message)) errors.push(message);
  };
  const failed = () => {
    if (errors.length > 0) throw new ConfigError(errors.join('\n'));
  };
  if (!isRecord(raw)) throw new ConfigError(`${file}: expected a mapping, project: { modules: ... }`);
  if (Object.hasOwn(raw, 'root')) throw new ConfigError('root: unknown key; rename it to project');
  const unknownKeys = Object.keys(raw).filter((key) => !keys.includes(key));
  for (const key of unknownKeys) fail(`${key}: unknown key; a config takes ${keys.join(', ')}`);
  checkPlugins(raw.plugins, plugins, fail);
  const check: Check = { fail, ruleIds, renamed, options, moduleOptions, exportOptions };
  const named = namedRulesets(
    raw.rulesets,
    rulesets,
    (value, at, names) => toRules(check, value, at, names),
    fail,
    renamed,
  );
  const structure = parseStructure(raw, fail, named.parse);
  named.checkUsed();
  failed();
  markTests(structure.archetypes, fail);
  const passing = inheritance(structure.archetypes);
  checkInheritance(structure.archetypes, passing, fail);
  checkReferences(structure.archetypes, passing, structure.pending, fail);
  checkInputs(structure.archetypes, structure.pending, fail);
  const config: ConfigData = {
    file,
    root: structure.root,
    archetypes: Object.fromEntries(
      Object.entries(structure.archetypes).map(([name, archetype]) => [name, archetypeData(archetype)]),
    ),
    tsconfig: tsconfigs(raw.tsconfig, fail),
  };
  failed();
  return config;
};

const archetypeData = (archetype: ArchetypeData): ArchetypeData =>
  defined({ ...archetype, modules: archetype.modules.map(defined) });

const checkPlugins = (declared: unknown, loaded: readonly string[], fail: Fail) => {
  if (declared === undefined) return;
  if (!isRecord(declared) || !Object.values(declared).every(isName)) {
    fail('plugins: expected plugin paths by namespace, { wt: ./rules/wt.ts }');
    return;
  }
  for (const namespace of Object.keys(declared).filter((namespace) => !loaded.includes(namespace)))
    fail(`plugins.${namespace}: not loaded; warp loads each plugin from its path before reading the config`);
};

const tsconfigs = (value: unknown, fail: Fail): string[] => {
  const paths = [value ?? 'tsconfig.json'].flat();
  if (paths.length === 0 || !paths.every(isName)) fail('tsconfig: expected a path or a list of paths');
  return paths as string[];
};
