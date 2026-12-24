import {
  type ArchetypeData,
  type ConfigData,
  type DirModuleData,
  type ExposesData,
  type ModuleData,
  type OfData,
  type RefData,
} from '../config/data.ts';
import { show } from '../config/text.ts';
import { exposesOf } from '../surface/exposesOf.ts';
import { inheritedAt } from '../model/inherited.ts';
import { verdicts } from '../model/reach.ts';
import {
  ancestors,
  archetypeOf,
  areSiblings,
  declarationOf,
  type Model,
  type ModuleView,
  openedOf,
  subtree,
} from '../model/resolve.ts';

export interface Site {
  label: string;
  holder: ModuleView;
  add(config: ConfigData, ref: RefData): ConfigData;
  self?: string;
  named: readonly RefData[];
  tests: boolean;
}

export type Fix =
  | { kind: 'using'; site: string; ref: RefData; group?: { name: string; replaces: string[] } }
  | { kind: 'of'; name: string; site: string }
  | {
      kind: 'require';
      archetype: string;
      name: string;
      sites: string[];
      module: string;
      tests?: true;
      fence?: true;
    }
  | { kind: 'expose'; archetype: string; ref: RefData }
  | { kind: 'test-expose'; archetype: string; ref: RefData }
  | { kind: 'expose-file'; archetype: string; pattern: string };

interface Change {
  fix: Fix;
  config: ConfigData;
}

const lineage = (module: ModuleView): ModuleView[] => [module, ...ancestors(module)];

const continues = (archetype: ArchetypeData): boolean => archetype.inline === true && archetype.fence !== true;

export const namedArchetype = (config: ConfigData, name: string): string => {
  const archetype = config.archetypes[name]!;
  return continues(archetype) ? namedArchetype(config, archetype.parent!) : name;
};

const withArchetype = (config: ConfigData, name: string, change: (archetype: ArchetypeData) => ArchetypeData) => ({
  ...config,
  archetypes: { ...config.archetypes, [name]: change(config.archetypes[name]!) },
});

const withModule = (config: ConfigData, archetype: string, name: string, change: (module: ModuleData) => ModuleData) =>
  withArchetype(config, archetype, (data) => ({
    ...data,
    modules: data.modules.map((module) => (module.name === name ? change(module) : module)),
  }));

const withOwnLine = (config: ConfigData, archetype: string, name: string): ConfigData =>
  withArchetype(config, archetype, (data) =>
    data.modules.some((module) => module.name === name)
      ? data
      : { ...data, modules: [...data.modules, { kind: 'test', name, adds: true, patterns: [], using: [] }] },
  );

const declarationSite = (config: ConfigData, module: ModuleView): Site => {
  const holder = module.parent!;
  const archetype = holder.archetype!;
  return {
    label: `${archetype}.${module.name}.dependencies`,
    holder,
    add: (from, ref) =>
      withModule(
        withOwnLine(from, archetype, module.name!),
        archetype,
        module.name!,
        (data) => ({ ...data, using: [...data.using, ref] }) as ModuleData,
      ),
    self: module.name!,
    named: archetypeOf(config, holder)!.modules.find((own) => own.name === module.name)?.using ?? [],
    tests: module.test === true,
  };
};

const useSite = (config: ConfigData, used: ModuleView, holder: ModuleView): Site => {
  const { inputs, groupInputs, testInputs, testGroupInputs } = declarationOf(config, used) as DirModuleData;
  const slots = archetypeOf(config, used)!.testRequires ?? [];
  const taken = [inputs, groupInputs, testInputs, testGroupInputs].flatMap((bound) => Object.keys(bound ?? {}));
  return {
    label: `${holder.archetype}.${used.name}.test.dependencies`,
    holder,
    add: (from, ref) =>
      withModule(from, holder.archetype!, used.name!, (data) => {
        const use = data as DirModuleData;
        return taken.includes(show(ref)) ? use : { ...use, testInputs: { ...use.testInputs, [show(ref)]: ref } };
      }),
    self: used.name!,
    named: Object.entries({ ...testInputs, ...testGroupInputs }).flatMap(([name, bound]) =>
      slots.includes(name) ? [] : bound,
    ),
    tests: true,
  };
};

export const sitesOf = (config: ConfigData, model: Model, file: string): Site[] => {
  const module = model.moduleOf(file);
  if (!module || module.looseFiles.includes(file)) return [];
  return module.parent ? [declarationSite(config, module)] : [];
};

const useSitesOf = (config: ConfigData, model: Model, file: string): Site[] => {
  const used = model.moduleOf(file)!.parent;
  if (!model.isTest(file) || !used?.parent || used.test || archetypeOf(config, used)!.inline) return [];
  return [useSite(config, used, used.parent)];
};

const surfacesOf = ({ exposes, testExposes }: ArchetypeData, tests: boolean): string[] => [
  ...new Set([
    ...(exposes?.kind === 'surfaces' ? Object.keys(exposes.surfaces) : []),
    ...(tests ? Object.keys(testExposes ?? {}) : []),
  ]),
];

const moduleRefs = (config: ConfigData, module: ModuleView, tests: boolean, up = 0, top = false): RefData[] => {
  const surfaces = module.kind === 'dir' ? surfacesOf(archetypeOf(config, module)!, tests) : [];
  const name = module.name!;
  const out = { ...(up > 0 ? { up } : {}), ...(top ? { top: true as const } : {}) };
  return [
    ...surfaces.map((surface): RefData => ({ kind: 'module', module: name, surface, ...out })),
    { kind: 'module', module: name, ...out },
  ];
};

const levels = (config: ConfigData, holder: ModuleView): ModuleView[] => {
  const found = [holder];
  for (let at = holder; continues(archetypeOf(config, at)!) && at.parent; at = at.parent) found.push(at.parent);
  return found;
};

const declares = (config: ConfigData, level: ModuleView, name: string): boolean =>
  archetypeOf(config, level)!.modules.some((module) => module.name === name) || inheritedAt(config, level).has(name);

const inputsOf = (config: ConfigData, site: Site): RefData[] => {
  const named = config.archetypes[namedArchetype(config, site.holder.archetype!)]!;
  const names = [...named.requires, ...(site.tests ? (named.testRequires ?? []) : [])];
  return names.map((name): RefData => ({ kind: 'required', name }));
};

interface Search {
  model: Model;
  from: string;
  to: string;
}

const allowed = ({ model, from, to }: Search, config: ConfigData): boolean =>
  verdicts(config, model).verdict(from, to)!.allowed;

const targetLineage = ({ model, to }: Search): ModuleView[] => lineage(model.moduleOf(to)!);

const sameDeclaration = (a: ModuleView, b: ModuleView): boolean => areSiblings(a, b) && a.name === b.name;

const reachable = (search: Search): ModuleView[] => {
  const importer = lineage(search.model.moduleOf(search.from)!);
  return targetLineage(search).filter((module) => !importer.some((own) => sameDeclaration(own, module)));
};

const nameable = (site: Site, module: ModuleView): boolean =>
  !(module.parent === site.holder && module.name === site.self) && (site.tests || !module.test);

const usingChanges = function* (search: Search, config: ConfigData): Generator<Change[]> {
  const targets = reachable(search);
  const { model, from } = search;
  for (const site of [...sitesOf(config, model, from), ...useSitesOf(config, model, from)]) {
    const scopes = levels(config, site.holder);
    const own = scopes.flatMap((level, up) =>
      targets
        .filter((module) => module.parent === level && nameable(site, module))
        .flatMap((module) => {
          const shadowed = scopes.slice(0, up).some((nearer) => declares(config, nearer, module.name!));
          if (!shadowed) return moduleRefs(config, module, site.tests, up);
          return up === scopes.length - 1 ? moduleRefs(config, module, site.tests, up, true) : [];
        }),
    );
    for (const ref of [...own, ...inputsOf(config, site)]) {
      const group = groupTaking(config, site, ref);
      yield [
        { fix: { kind: 'using', site: site.label, ref, ...(group ? { group } : {}) }, config: site.add(config, ref) },
      ];
    }
  }
};

const refKey = (ref: RefData): string => `${show(ref)}@${ref.kind === 'package' ? 0 : (ref.up ?? 0)}`;

const groupsInScope = (config: ConfigData, site: Site): { name: string; refs: RefData[] }[] =>
  levels(config, site.holder).flatMap((level, up) =>
    (archetypeOf(config, level)!.groups ?? [])
      .filter((group) => site.tests || !group.test)
      .map((group) => ({
        name: group.at.slice(group.at.lastIndexOf('.') + 1),
        refs: group.refs.map((ref) =>
          ref.kind === 'module' && !ref.top && up > 0 ? { ...ref, up: (ref.up ?? 0) + up } : ref,
        ),
      })),
  );

const groupTaking = (
  config: ConfigData,
  site: Site,
  ref: RefData,
): { name: string; replaces: string[] } | undefined => {
  const named = new Set(site.named.map(refKey));
  const found = groupsInScope(config, site).find(
    (group) =>
      group.refs.some((member) => refKey(member) === refKey(ref)) &&
      group.refs.every((member) => refKey(member) === refKey(ref) || named.has(refKey(member))),
  );
  if (!found) return undefined;
  const replaces = found.refs.filter((member) => refKey(member) !== refKey(ref)).map(show);
  return { name: found.name, replaces };
};

interface Use {
  holder: string;
  name: string;
}

const bindingAt = (
  config: ConfigData,
  chain: ReadonlySet<string>,
  { holder }: Use,
  name: string,
): RefData | undefined => {
  for (let key = holder, up = 0; ; up += 1) {
    const at = config.archetypes[key]!;
    if (at.modules.some((module) => module.name === name))
      return { kind: 'module', module: name, ...(up > 0 ? { up } : {}) };
    if (!continues(at)) break;
    key = at.parent!;
  }
  return chain.has(namedArchetype(config, holder)) ? { kind: 'required', name } : undefined;
};

const usesOf = (config: ConfigData, archetype: string): Use[] =>
  Object.entries(config.archetypes).flatMap(([holder, data]) =>
    data.modules
      .filter((module) => module.kind === 'dir' && module.archetype === archetype)
      .map((module) => ({ holder, name: module.name })),
  );

const chainTo = (config: ConfigData, holder: ModuleView, target: ModuleView): string[] | undefined => {
  const scope = target.parent!.instance;
  const chain: string[] = [];
  for (let instance = holder.instance; instance.parent; instance = instance.parent.instance) {
    if (!chain.includes(instance.archetype!)) chain.push(instance.archetype!);
    if (instance.parent.instance === scope) return chain;
  }
  return undefined;
};

const requireChanges = function* (search: Search, config: ConfigData): Generator<Change[]> {
  const targets = reachable(search).filter((target) => !target.test);
  const { model, from } = search;
  for (const site of [...useSitesOf(config, model, from), ...sitesOf(config, model, from)])
    for (const module of targets) {
      const chain = chainTo(config, site.holder, module);
      const changes = chain && requirement(config, site, chain, module);
      if (changes) yield changes;
    }
};

const requirement = (
  config: ConfigData,
  site: Site,
  chain: readonly string[],
  module: ModuleView,
): Change[] | undefined => {
  const name = module.name!;
  const inputs = (data: ArchetypeData) => [...data.requires, ...(site.tests ? (data.testRequires ?? []) : [])];
  if (inputs(config.archetypes[chain[0]!]!).includes(name)) return undefined;
  const passing = new Set(chain);
  let required = config;
  const fixes: Change[] = [];
  for (const archetype of chain.filter((at) => !inputs(config.archetypes[at]!).includes(name))) {
    const uses = usesOf(config, archetype);
    const bindings = uses.map((use) => bindingAt(config, passing, use, name));
    if (bindings.includes(undefined)) return undefined;
    required = requireAt(required, archetype, name, site.tests === true, bindings as RefData[]);
    const sites = uses.map((use) => `${use.holder}.${use.name}`);
    const fix: Fix = {
      kind: 'require',
      archetype,
      name,
      sites,
      module: name,
      ...(site.tests ? { tests: true } : {}),
      ...(config.archetypes[archetype]!.fence ? { fence: true } : {}),
    };
    fixes.push({ fix, config: required });
  }
  const ref: RefData = { kind: 'required', name };
  return [...fixes, { fix: { kind: 'using', site: site.label, ref }, config: site.add(required, ref) }];
};

const requireAt = (
  config: ConfigData,
  archetype: string,
  name: string,
  tests: boolean,
  bindings: readonly RefData[],
): ConfigData => {
  const required = withArchetype(config, archetype, (data) =>
    tests
      ? { ...data, testRequires: [...(data.testRequires ?? []), name] }
      : { ...data, requires: [...data.requires, name] },
  );
  return usesOf(config, archetype).reduce(
    (bound, use, index) =>
      withModule(bound, use.holder, use.name, (declared) => {
        const dir = declared as DirModuleData;
        return tests
          ? { ...dir, testInputs: { ...dir.testInputs, [name]: bindings[index]! } }
          : { ...dir, inputs: { ...dir.inputs, [name]: bindings[index]! } };
      }),
    required,
  );
};

const relative = (module: ModuleView, file: string): string =>
  module.dir === '' ? file : file.slice(module.dir.length + 1);

const patternsOf = (exposes: ExposesData): string[] => (exposes.kind === 'files' ? exposes.patterns : []);

const exposeChange = (search: Search, config: ConfigData, hiddenBy: ModuleView): Change | undefined => {
  if (hiddenBy.kind !== 'dir') return exposeFilesModule(search, config, hiddenBy);
  if (search.model.isTest(search.to) && !hiddenBy.test) return testExposeChange(search, config, hiddenBy);
  const archetype = hiddenBy.archetype!;
  const exposes = exposesOf(config.archetypes[archetype]!);
  const child = targetLineage(search).find((module) => module.parent === hiddenBy);
  if (exposes.kind === 'surfaces' || (exposes.kind === 'none' && child)) {
    if (!child) return undefined;
    const ref: RefData = { kind: 'module', module: child.name! };
    const named = exposes.kind === 'surfaces' ? exposes.surfaces : {};
    const surfaces = { ...named, [child.name!]: [...(named[child.name!] ?? []), ref] };
    return {
      fix: { kind: 'expose', archetype, ref },
      config: withArchetype(config, archetype, (data) => ({ ...data, exposes: { kind: 'surfaces', surfaces } })),
    };
  }
  if (exposes.kind === 'all' || (exposes.kind === 'files' && exposes.entry)) return undefined;
  const pattern = relative(hiddenBy, search.to);
  const opened: ExposesData = { kind: 'files', patterns: [...patternsOf(exposes), pattern] };
  return {
    fix: { kind: 'expose-file', archetype, pattern },
    config: withArchetype(config, archetype, (data) => ({ ...data, exposes: opened })),
  };
};

const testExposeChange = (search: Search, config: ConfigData, hiddenBy: ModuleView): Change | undefined => {
  const child = targetLineage(search).find((module) => module.parent === hiddenBy);
  if (!child) return undefined;
  const archetype = hiddenBy.archetype!;
  const ref: RefData = { kind: 'module', module: child.name! };
  const surfaces = config.archetypes[archetype]!.testExposes ?? {};
  const testExposes = { ...surfaces, [child.name!]: [...(surfaces[child.name!] ?? []), ref] };
  return {
    fix: { kind: 'test-expose', archetype, ref },
    config: withArchetype(config, archetype, (data) => ({ ...data, testExposes })),
  };
};

const exposeFilesModule = (search: Search, config: ConfigData, hiddenBy: ModuleView): Change | undefined => {
  const archetype = hiddenBy.parent!.archetype!;
  const declared = declarationOf(config, hiddenBy);
  if (declared?.kind === 'dir') return undefined;
  const exposes = exposesOf(declared!);
  if (exposes.kind === 'all') return undefined;
  const pattern = relative(hiddenBy, search.to);
  return {
    fix: { kind: 'expose-file', archetype: `${archetype}.${hiddenBy.name}`, pattern },
    config: withModule(config, archetype, hiddenBy.name!, (data) => ({
      ...data,
      exposes: { kind: 'files', patterns: [...patternsOf(exposes), pattern] },
    })),
  };
};

const uses = (config: ConfigData, model: Model, from: ModuleView, under: ModuleView): Set<ModuleView> => {
  const judge = verdicts(config, model);
  const production = subtree(from).filter((module) => !module.test);
  const reached = production.flatMap((module) =>
    module.files.slice(0, 1).flatMap((file) => (judge.reach(file) ?? []).flatMap((grant) => [...grant.files])),
  );
  const found = new Set<ModuleView>();
  for (const to of reached) {
    const target = model.moduleOf(to);
    if (target && lineage(target).includes(under)) found.add(topOf(target, under));
  }
  found.delete(from);
  return found;
};

const reaches = (config: ConfigData, model: Model, from: ModuleView, to: ModuleView, under: ModuleView): boolean => {
  const seen = new Set<ModuleView>([from]);
  for (const at of seen) {
    if (at === to) return true;
    for (const next of uses(config, model, at, under)) seen.add(next);
  }
  return false;
};

const topOf = (module: ModuleView, under: ModuleView): ModuleView => {
  let at = module;
  while (at.parent && at.parent !== under) at = at.parent;
  return at;
};

const loops = ({ model, from, to }: Search, config: ConfigData): boolean => {
  if (model.isTest(from)) return false;
  const source = model.moduleOf(from)!;
  const target = model.moduleOf(to)!;
  const common = [...lineage(source)].find((module) => lineage(target).includes(module));
  if (!common || common === source || common === target) return false;
  return reaches(config, model, topOf(target, common), topOf(source, common), common);
};

export const openingFor = (config: ConfigData, model: Model, from: string, to: string): Fix | undefined =>
  opening({ model, from, to }, config, false)?.fix;

const opening = (state: Search, config: ConfigData, near: boolean): Change | undefined => {
  const target = state.model.moduleOf(state.to)!;
  const tests = state.model.moduleOf(state.from)!;
  if (tests.test)
    for (const opened of near && !beside(tests, target) ? [] : openings(config, tests.parent!, target)) {
      const archetype = tests.parent!.archetype!;
      const of = [...openedOf(config, tests), opened];
      const changed = withModule(config, archetype, tests.name!, (data) => ({ ...data, of }) as ModuleData);
      if (allowed(state, changed))
        return { fix: { kind: 'of', name: ofText(opened), site: `${archetype}.${tests.name}.of` }, config: changed };
    }
  return undefined;
};

const beside = (tests: ModuleView, target: ModuleView): boolean =>
  target.parent === tests.parent || target === holderOfTests(tests);

const holderOfTests = (tests: ModuleView): ModuleView =>
  tests.parent!.test ? holderOfTests(tests.parent!) : tests.parent!;

const openings = (config: ConfigData, holder: ModuleView, target: ModuleView): OfData[] => {
  if (target === holder) return holder.parent ? [{ kind: 'self' }] : [];
  const chain = lineage(target);
  const scopes = levels(config, holder);
  return scopes.flatMap((level, up) => {
    const at = chain.indexOf(level);
    if (at <= 0) return [];
    const [first, ...path] = chain
      .slice(0, at)
      .reverse()
      .map((module) => module.name!);
    const ref = (top: boolean): OfData => ({
      kind: 'module',
      ref: { kind: 'module', module: first!, ...(up > 0 ? { up } : {}), ...(top ? { top: true as const } : {}) },
      path,
    });
    return up > 0 && up === scopes.length - 1 ? [ref(false), ref(true)] : [ref(false)];
  });
};

const ofText = (opened: OfData): string =>
  opened.kind === 'self' ? 'self' : [show(opened.ref), ...opened.path].join('.');

const search = (state: Search, config: ConfigData, fixes: Fix[]): Fix[] | undefined => {
  const verdict = verdicts(config, state.model).verdict(state.from, state.to)!;
  if (verdict.allowed) return fixes;
  const unnameable = verdict.reason === 'private' || verdict.reason === 'above';
  const opened = unnameable && opening(state, config, true);
  if (opened) return [...fixes, opened.fix];
  if (verdict.reason === 'private') {
    const change = exposeChange(state, config, verdict.hiddenBy);
    return change && search(state, change.config, [...fixes, change.fix]);
  }
  const named = naming(state, config);
  if (named) return [...fixes, ...named];
  const hidden = hiddenOnTheWay(state, config);
  const change = hidden && exposeChange(state, config, hidden);
  return change && search(state, change.config, [...fixes, change.fix]);
};

const naming = (state: Search, config: ConfigData): Fix[] | undefined => {
  for (const candidates of [usingChanges, requireChanges])
    for (const changes of candidates(state, config)) {
      const changed = changes.at(-1)!.config;
      if (allowed(state, changed) && !loops(state, changed)) return changes.map((change) => change.fix);
    }
  return undefined;
};

const hiddenOnTheWay = ({ model, from, to }: Search, config: ConfigData): ModuleView | undefined => {
  const judge = verdicts(config, model);
  const above = lineage(model.moduleOf(from)!);
  const view = model.isTest(from) ? 'test' : 'production';
  return lineage(model.moduleOf(to)!)
    .filter((module) => !above.includes(module))
    .find((module) => !judge.surface(module, undefined, view).has(to));
};

export const fixesFor = (config: ConfigData, model: Model, from: string, to: string): Fix[] | undefined =>
  search({ model, from, to }, config, []);
