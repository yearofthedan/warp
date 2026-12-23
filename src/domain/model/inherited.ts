import type { ConfigData, OfData, RefData, RulesetData, TestModuleData } from '../config/data.ts';

interface Place {
  name?: string;
  archetype?: string;
  test?: true;
  parent?: Place;
}

interface Line {
  at: Place;
  data: TestModuleData;
}

export interface Inherited {
  data: TestModuleData;
  lines: TestModuleData[];
  written: string[];
}

type Lines = ReadonlyMap<string, readonly Line[]>;

const none: Lines = new Map();

const caches = new WeakMap<ConfigData, WeakMap<Place, ReadonlyMap<string, Inherited>>>();

export const inheritedAt = (config: ConfigData, place: Place): ReadonlyMap<string, Inherited> => {
  const cache = caches.get(config) ?? new WeakMap<Place, ReadonlyMap<string, Inherited>>();
  caches.set(config, cache);
  const cached = cache.get(place);
  if (cached) return cached;
  const found = new Map(
    [...takenBy(config, place)].map(([name, lines]) => [
      name,
      {
        data: merged(place, lines),
        lines: lines.map((line) => line.data),
        written: lines.map((line) => `${line.at.archetype}.${name}`),
      },
    ]),
  );
  cache.set(place, found);
  return found;
};

const modulesAt = (config: ConfigData, place: Place) => config.archetypes[place.archetype!]?.modules ?? [];

const passedBy = (config: ConfigData, place: Place | undefined): Lines => {
  if (!place || place.test) return none;
  const passed = new Map(passedBy(config, place.parent));
  for (const data of modulesAt(config, place))
    if (data.kind === 'test' && data.inherited) passed.set(data.name, linesOf(passed, { at: place, data }));
  return passed;
};

const takenBy = (config: ConfigData, place: Place): Lines => {
  if (!place.parent || place.test) return none;
  const above = passedBy(config, place.parent);
  const taken = new Map(above);
  for (const data of modulesAt(config, place)) {
    if (data.kind !== 'test') taken.delete(data.name);
    else if (data.inherited || above.has(data.name)) taken.set(data.name, linesOf(above, { at: place, data }));
  }
  return taken;
};

const linesOf = (above: Lines, line: Line): readonly Line[] =>
  line.data.adds ? [...(above.get(line.data.name) ?? []), line] : [line];

const depth = (place: Place): number => (place.parent ? depth(place.parent) + 1 : 0);

const merged = (place: Place, lines: readonly Line[]): TestModuleData => {
  const [first, ...more] = lines.map(({ at, data }) => moved(data, depth(place) - depth(at)));
  return more.reduce(
    (base, line) => ({
      ...base,
      ...line,
      patterns: base.patterns,
      using: [...base.using, ...line.using],
      ...joined('of', base.of, line.of),
      ...joined('ruleset', base.ruleset, line.ruleset),
    }),
    first!,
  );
};

const joined = <Key extends string, Item>(
  key: Key,
  base: readonly Item[] = [],
  line: readonly Item[] = [],
): Partial<Record<Key, Item[]>> =>
  base.length + line.length > 0 ? ({ [key]: [...base, ...line] } as Record<Key, Item[]>) : {};

const moved = (data: TestModuleData, down: number): TestModuleData => {
  if (down === 0) return data;
  return {
    ...data,
    using: data.using.map((ref) => movedRef(ref, down)),
    ...(data.of ? { of: data.of.map((opened) => movedOf(opened, down)) } : {}),
    ...(data.ruleset ? { ruleset: movedRuleset(data.ruleset, down) } : {}),
  };
};

const movedRef = <Ref extends RefData>(ref: Ref, down: number): Ref =>
  ref.kind === 'package' || (ref.kind === 'module' && ref.each)
    ? ref
    : { ...ref, up: (ref.up ?? 0) + down, written: ref };

const movedOf = (opened: OfData, down: number): OfData =>
  opened.kind === 'self' ? opened : { ...opened, ref: movedRef(opened.ref, down) };

const isRef = (value: unknown): value is RefData =>
  typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'module';

const movedRuleset = (ruleset: RulesetData, down: number): RulesetData => {
  const option = (value: unknown) =>
    Array.isArray(value) ? value.map((item) => (isRef(item) ? movedRef(item, down) : item)) : value;
  return ruleset.map((layer) =>
    Object.fromEntries(
      Object.entries(layer).map(([rule, setting]) => [
        rule,
        typeof setting === 'boolean'
          ? setting
          : Object.fromEntries(Object.entries(setting).map(([key, value]) => [key, option(value)])),
      ]),
    ),
  );
};
