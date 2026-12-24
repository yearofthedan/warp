import { ConfigError } from '../../errors/configError.ts';
import type { RefData, RuleSettingsData } from '../../config/data.ts';
import { packageOf } from '../names/resolve.ts';
import type { Names } from '../names/ruleset.ts';
import { type Fail, isRecord } from '../shared/shared.ts';

export interface Check {
  fail: Fail;
  ruleIds?: ReadonlySet<string> | undefined;
  renamed?: Readonly<Record<string, string>> | undefined;
  options: Readonly<Record<string, (raw: Record<string, unknown>, at: string) => unknown>>;
  moduleOptions: Readonly<Record<string, readonly string[]>>;
  exportOptions: Readonly<Record<string, readonly string[]>>;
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
  const resolved = (keys: readonly string[] = [], resolve: ResolveEntries) =>
    keys
      .filter((key) => options[key] !== undefined)
      .map((key) => [key, resolve(check, options[key] as string[], `${where}.${id}.${key}`, names)]);
  return {
    ...options,
    ...Object.fromEntries([
      ...resolved(check.moduleOptions[id], modules),
      ...resolved(check.exportOptions[id], exportsNamed),
    ]),
  };
};

type ResolveEntries = (check: Check, entries: readonly string[], where: string, names: Names | undefined) => RefData[];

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

const exportsNamed = (check: Check, entries: readonly string[], where: string, names: Names | undefined): RefData[] =>
  entries.flatMap((entry) => {
    const [, source, name] = /^([^#*]*[^#*:])#([\w$]+)$/.exec(entry) ?? [];
    if (source === undefined || name === undefined) {
      check.fail(`${where}: '${entry}': name one export of a module or package, such as web#Get or npm:web#Get`);
      return [];
    }
    const from = packageOf(source) ?? modules(check, [source], where, names)[0];
    return from ? [{ ...from, exported: name }] : [];
  });
