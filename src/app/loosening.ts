import type { ConfigData } from '../domain/config/data.ts';
import type { Model, ModuleView } from '../domain/model/resolve.ts';
import { type RuleAt, type Settings, settings } from '../domain/settings/settings.ts';
import { type Loosening, namingOptions } from '../domain/rules/rule.ts';

interface RuleShape {
  id: string;
  defaults?: object;
  moduleOptions?: readonly string[];
  exportOptions?: readonly string[];
}

interface Side {
  config: ConfigData;
  model: Model;
}

interface Found extends Loosening {
  was: RuleAt;
}

export interface Loosened {
  found: Loosening[];
  strict: Settings;
}

export const loosenings = (head: Side, base: Side, rules: readonly RuleShape[]): Loosened => {
  const [now, then] = [settings(head.config, head.model), settings(base.config, base.model)];
  const baseModules = new Map(base.model.places.map((module) => [module.id, module]));
  const found = rules.flatMap(({ id, defaults, ...rule }) =>
    head.model.places.flatMap((module): Found[] => {
      const other = baseModules.get(module.id);
      if (!other) return [];
      const was = then.atModule(other, id, defaults, namingOptions(rule));
      const change = loosened(was, now.atModule(module, id, defaults, namingOptions(rule)));
      return change === undefined ? [] : [{ rule: id, module: module.id, change, was }];
    }),
  );
  const byPlace = new Map(found.map((entry) => [`${entry.rule}\0${entry.module}`, entry.was]));
  const at = (module: ModuleView | undefined, id: string): RuleAt | undefined =>
    module && byPlace.get(`${id}\0${module.id}`);
  return {
    found: found.map(({ rule, module, change }) => ({ rule, module, change })),
    strict: {
      atFile: (file, id, ...rest) => at(head.model.moduleOf(file), id) ?? now.atFile(file, id, ...rest),
      atModule: (module, id, ...rest) => at(module, id) ?? now.atModule(module, id, ...rest),
    },
  };
};

const loosened = (was: RuleAt, now: RuleAt): string | undefined => {
  if (!was.on) return undefined;
  if (!now.on) return 'off';
  const changes = Object.entries(now.options).flatMap(([key, value]) => {
    const before = was.options[key];
    if (typeof value === 'number' && typeof before === 'number' && value > before)
      return [`${key} ${before} → ${value}`];
    if (Array.isArray(value) && Array.isArray(before)) {
      const added = value.filter((entry) => !before.includes(entry));
      return added.length > 0 ? [`${key} + ${added.join(', ')}`] : [];
    }
    return [];
  });
  return changes.length > 0 ? changes.join(', ') : undefined;
};
