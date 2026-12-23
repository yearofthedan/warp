import { ConfigError } from '../../errors/configError.ts';
import type { RefData, RuleSettingsData, RulesetData } from '../../config/data.ts';
import type { Names, ParseRuleset } from '../names/ruleset.ts';
import { type Fail, isRecord, list } from '../shared/shared.ts';

export type ParseRules = (value: unknown, at: string, names?: Names) => RuleSettingsData | undefined;

export interface Rulesets {
  parse: ParseRuleset;
  checkUsed(): void;
}

const rulesetKeys = ['extends', 'rules'];

interface Named {
  local: ReadonlyMap<string, unknown>;
  shared: Readonly<Record<string, unknown>>;
  renamed: Readonly<Record<string, string>>;
  parseRules: ParseRules;
  fail: Fail;
  extended: Set<string>;
}

export const rulesets = (
  named: unknown,
  shared: Readonly<Record<string, unknown>>,
  parseRules: ParseRules,
  fail: Fail,
  renamed: Readonly<Record<string, string>> = {},
): Rulesets => {
  const state: Named = {
    local: localRulesets(named, fail),
    shared,
    renamed,
    parseRules,
    fail,
    extended: new Set(),
  };
  return {
    parse: (value, at, names) => (value === undefined ? undefined : flatten(state, value, at, [], names)),
    checkUsed: () => {
      for (const name of [...state.local.keys()].filter((name) => !state.extended.has(name)))
        fail(`rulesets.${name}: nothing extends it; a named ruleset applies through a ruleset's extends`);
    },
  };
};

const localRulesets = (value: unknown, fail: Fail): Map<string, unknown> => {
  if (value === undefined) return new Map();
  if (!isRecord(value)) {
    fail('rulesets: expected rulesets by name, { strict: { rules: {...} } }');
    return new Map();
  }
  for (const name of Object.keys(value).filter((name) => name.includes(':')))
    fail(`rulesets.${name}: a name has no ':', which marks a plugin's ruleset`);
  return new Map(Object.entries(value).filter(([name]) => !name.includes(':')));
};

const flatten = (state: Named, value: unknown, at: string, seen: readonly string[], names?: Names): RulesetData => {
  const def = Array.isArray(value) ? { extends: value } : value === 'off' ? { rules: 'off' } : value;
  if (!isRecord(def)) {
    state.fail(`${at}: expected a ruleset, off, [warp:boundaries] or { extends: [warp:boundaries], rules: {...} }`);
    return [];
  }
  for (const key of Object.keys(def).filter((key) => !rulesetKeys.includes(key)))
    state.fail(`${at}: unknown key ${key}; a ruleset takes ${rulesetKeys.join(', ')}`);
  const bases = [def.extends ?? []].flat().flatMap((base) => baseOf(state, base, `${at}.extends`, seen));
  const own = state.parseRules(def.rules, `${at}.rules`, names);
  return own ? [...bases, own] : bases;
};

const unknownRuleset = ({ shared, local, renamed }: Named, name: string): string =>
  Object.hasOwn(renamed, name)
    ? `${name} is now called ${renamed[name]}`
    : `'${name}' is no ruleset; extend ${list([...Object.keys(shared), ...local.keys()], 'nothing')}`;

const baseOf = (state: Named, base: unknown, at: string, seen: readonly string[]): RulesetData => {
  const local = typeof base === 'string' && state.local.has(base);
  if (typeof base !== 'string' || !(local || Object.hasOwn(state.shared, base))) {
    state.fail(`${at}: ${unknownRuleset(state, String(base))}`);
    return [];
  }
  if (seen.includes(base)) {
    state.fail(`${at}: ${[...seen, base].join(' extends ')}, a loop`);
    return [];
  }
  state.extended.add(base);
  return resolveNamed(state, base, local, seen);
};

const resolveNamed = (state: Named, name: string, local: boolean, seen: readonly string[]): RulesetData => {
  const def = local ? state.local.get(name) : state.shared[name];
  return flatten(state, def, local ? `rulesets.${name}` : name, [...seen, name]);
};

export interface Check {
  fail: Fail;
  ruleIds?: ReadonlySet<string> | undefined;
  renamed?: Readonly<Record<string, string>> | undefined;
  options: Readonly<Record<string, (raw: Record<string, unknown>, at: string) => unknown>>;
  moduleOptions: Readonly<Record<string, readonly string[]>>;
}

export const toRules = (check: Check, value: unknown, where: string, names?: Names): RuleSettingsData | undefined => {
  if (value === undefined) return undefined;
  if (value === 'off') return { '*': false };
  if (!isRecord(value)) {
    check.fail(`${where}: expected off or rule settings by id`);
    return undefined;
  }
  return Object.fromEntries(
    Object.entries(value).flatMap(([id, setting]) => {
      const parsed = toSetting(check, id, setting, where, names);
      return parsed === undefined ? [] : [[id, parsed]];
    }),
  ) as RuleSettingsData;
};

const toSetting = (check: Check, id: string, setting: unknown, where: string, names: Names | undefined) => {
  if (id !== '*' && check.ruleIds && !check.ruleIds.has(id)) check.fail(unknownRule(check, id, where));
  else if (id === '*' && setting !== 'off' && setting !== false)
    check.fail(`${where}.*: expected off; turn rules on by name, or extend a ruleset such as warp:boundaries`);
  else if (setting === 'on' || setting === 'off') return setting === 'on';
  else if (typeof setting === 'boolean') return setting;
  else if (isRecord(setting)) return checkOptions(check, id, setting, where, names);
  else check.fail(`${where}.${id}: expected on, off or options`);
  return undefined;
};

const unknownRule = ({ renamed = {} }: Check, id: string, where: string) =>
  Object.hasOwn(renamed, id)
    ? `${where}.${id}: this rule is now called ${renamed[id]}`
    : `${where}: no rule called ${id}`;

const checkOptions = (
  check: Check,
  id: string,
  options: Record<string, unknown>,
  where: string,
  names: Names | undefined,
) => {
  try {
    check.options[id]?.(options, `${where}.${id}`);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    check.fail(error.message);
    return { ...options };
  }
  const resolved = (check.moduleOptions[id] ?? [])
    .filter((key) => options[key] !== undefined)
    .map((key) => [key, modules(check, options[key] as string[], `${where}.${id}.${key}`, names)]);
  return { ...options, ...Object.fromEntries(resolved) };
};

const modules = (check: Check, entries: readonly string[], where: string, names: Names | undefined): RefData[] => {
  if (!names) {
    check.fail(`${where}: names modules, so it goes in a ruleset on the project, a module or an archetype`);
    return [];
  }
  return entries.flatMap((entry) => {
    const ref = names(entry, where);
    if (ref === undefined) return [];
    if (ref.kind === 'package' || ref.surface !== undefined) {
      check.fail(`${where}: '${entry}': name a module, not a package or a surface`);
      return [];
    }
    return [ref];
  });
};
