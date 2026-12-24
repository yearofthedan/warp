import { compileConfig } from '../domain/language/compile.ts';
import { ConfigError } from '../domain/errors/configError.ts';
import type { ConfigData } from '../domain/config/data.ts';
import { pluginRules, pluginRulesets, registry } from '../domain/rules/registry.ts';
import { type Builtins, type Rule, noOptions } from '../domain/rules/rule.ts';
import { type ConfigLines, placeProblems } from './configLines.ts';
import type { ConfigSource } from './ports.ts';

export interface LoadedConfigData {
  config: ConfigData;
  rules: Rule[];
}

export interface LoadOptions {
  builtins?: Builtins;
  file?: string;
  plugins?: Record<string, unknown>;
}

export const loadConfigData = (raw: unknown, { builtins, file, plugins = {} }: LoadOptions = {}): LoadedConfigData => {
  const rules = [...registry([...(builtins?.rules ?? []), ...pluginRules(plugins)]).values()];
  const config = compileConfig(raw, {
    ...(file === undefined ? {} : { file }),
    plugins: Object.keys(plugins),
    rulesets: pluginRulesets(builtins ? { ...plugins, warp: builtins } : plugins),
    ruleIds: builtins && new Set(rules.map((rule) => rule.id)),
    renamed: builtins?.renamed,
    options: Object.fromEntries(rules.map((rule) => [rule.id, rule.parseOptions ?? noOptions])),
    moduleOptions: Object.fromEntries(
      rules.flatMap((rule) => (rule.moduleOptions ? [[rule.id, rule.moduleOptions]] : [])),
    ),
    exportOptions: Object.fromEntries(
      rules.flatMap((rule) => (rule.exportOptions ? [[rule.id, rule.exportOptions]] : [])),
    ),
  });
  return { config, rules };
};

export interface LoadedConfig extends LoadedConfigData {
  lines: ConfigLines;
  digest: string;
  compile(raw: unknown): ConfigData;
}

export const loadConfig = async (
  source: ConfigSource,
  options: Omit<LoadOptions, 'file' | 'plugins'> = {},
): Promise<LoadedConfig> => {
  const { raw, plugins, lines, digest } = await source.read();
  try {
    const load = (from: unknown) => loadConfigData(from, { ...options, plugins, file: source.file });
    return { ...load(raw), lines, digest, compile: (from) => load(from).config };
  } catch (error) {
    if (error instanceof ConfigError) throw new ConfigError(placeProblems(lines, source.file, error.message));
    throw error;
  }
};
