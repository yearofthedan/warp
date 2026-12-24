import {
  type ArchetypeData,
  type ConfigData,
  type ModuleData,
  type RefData,
  type RuleSettingsData,
  type RulesetData,
} from '../config/data.ts';
import { namingOptions, type Rule } from '../rules/rule.ts';
import { packageText } from '../config/text.ts';
import { modulesNamed } from '../model/concrete.ts';
import { archetypeOf, declarationOf, type Model, type ModuleView } from '../model/resolve.ts';

export interface RuleAt {
  on: boolean;
  options: Record<string, unknown>;
}

export interface Settings {
  atFile(file: string, id: string, defaults?: object, namingKeys?: readonly string[]): RuleAt;
  atModule(module: ModuleView, id: string, defaults?: object, namingKeys?: readonly string[]): RuleAt;
}

interface Layer {
  ruleset: RulesetData | undefined;
  holder: ModuleView;
}

interface Settled {
  rules: RuleSettingsData;
  holder: ModuleView;
}

type TestRulesetOf = { testRuleset?: RulesetData } | undefined;

const layered = (config: ConfigData, module: ModuleView, test: boolean): Layer[] => {
  const pick = (place: ArchetypeData | ModuleData | undefined) =>
    test ? (place as TestRulesetOf)?.testRuleset : place?.ruleset;
  const inside = { ruleset: pick(archetypeOf(config, module)), holder: module };
  return module.parent ? [inside, { ruleset: pick(declarationOf(config, module)), holder: module.parent }] : [inside];
};

const production = (config: ConfigData, module: ModuleView): Layer[] => [
  ...(module.parent ? production(config, module.parent) : []),
  ...layered(config, module, false),
];

const tests = (config: ConfigData, module: ModuleView): Layer[] => [
  ...(module.parent ? tests(config, module.parent) : []),
  ...layered(config, module, true),
];

const layersOf = (config: ConfigData, module: ModuleView): Layer[] => {
  if (!module.test) return production(config, module);
  const chain: ModuleView[] = [];
  let holder = module;
  for (; holder.test && holder.parent; holder = holder.parent) chain.unshift(holder);
  return [
    ...production(config, holder),
    ...tests(config, holder),
    ...chain.flatMap((test) => layered(config, test, false)),
  ];
};

const named = (config: ConfigData, { holder }: Settled, refs: unknown): string[] =>
  (refs as RefData[]).flatMap((ref) => {
    const sources =
      ref.kind === 'package' ? [packageText(ref.pattern)] : modulesNamed(config, holder, ref).map(({ id }) => id);
    return ref.exported === undefined ? sources : sources.map((source) => `${source}#${ref.exported}`);
  });

const ruleAt = (
  config: ConfigData,
  layers: readonly Settled[],
  id: string,
  defaults: object = {},
  namingKeys: readonly string[] = [],
): RuleAt => {
  const at: RuleAt = { on: false, options: { ...defaults } };
  for (const layer of layers) {
    const setting = Object.hasOwn(layer.rules, id) ? layer.rules[id] : layer.rules['*'];
    if (setting === undefined) continue;
    at.on = setting !== false;
    if (typeof setting !== 'object') continue;
    const modules = namingKeys.filter((key) => Array.isArray(setting[key]));
    Object.assign(
      at.options,
      setting,
      Object.fromEntries(modules.map((key) => [key, named(config, layer, setting[key])])),
    );
  }
  return at;
};

export const settings = (config: ConfigData, model: Model): Settings => {
  const cache = new Map<ModuleView, readonly Settled[]>();
  const at = (module: ModuleView | undefined): readonly Settled[] => {
    if (!module) return [];
    let found = cache.get(module);
    if (!found)
      cache.set(
        module,
        (found = layersOf(config, module).flatMap(({ ruleset, holder }) =>
          (ruleset ?? []).map((rules) => ({ rules, holder })),
        )),
      );
    return found;
  };
  return {
    atFile: (file, id, defaults, namingKeys) => ruleAt(config, at(model.moduleOf(file)), id, defaults, namingKeys),
    atModule: (module, id, defaults, namingKeys) => ruleAt(config, at(module), id, defaults, namingKeys),
  };
};

export type ResolvedRules = Record<string, false | Record<string, unknown>>;

export interface RulesOf {
  defaults: ResolvedRules;
  module(module: ModuleView): ResolvedRules;
}

export const rulesOf = (
  config: ConfigData,
  model: Model,
  rules: readonly Pick<Rule, 'id' | 'defaults' | 'moduleOptions' | 'exportOptions'>[],
): RulesOf => {
  const settled = settings(config, model);
  return {
    defaults: Object.fromEntries(rules.map(({ id, defaults }) => [id, { ...defaults }])),
    module: (module) =>
      Object.fromEntries(
        rules.map((rule) => {
          const { id, defaults } = rule;
          const { on, options } = settled.atModule(module, id, defaults, namingOptions(rule));
          return [id, on ? options : false];
        }),
      ),
  };
};

const turnsOn = (ruleset: RulesetData | undefined): boolean =>
  ruleset !== undefined && ruleset.some((layer) => Object.values(layer).some((setting) => setting !== false));

const rulesetsOf = (place: ArchetypeData | ModuleData) => [
  place.ruleset,
  'testRuleset' in place ? place.testRuleset : undefined,
];

export const anyRuleOn = (config: ConfigData): boolean =>
  Object.values(config.archetypes).some((archetype) =>
    [archetype, ...archetype.modules].flatMap(rulesetsOf).some(turnsOn),
  );
