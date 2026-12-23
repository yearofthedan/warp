import {
  type ConfigData,
  type ExposesData,
  type FilesModuleData,
  type OfData,
  type RefData,
  type TestModuleData,
} from '../config/data.ts';
import { show } from '../config/text.ts';
import { exposesOf } from '../surface/exposesOf.ts';
import { type Concrete, concrete, concreteAll } from './concrete.ts';
import {
  archetypeOf,
  areSiblings,
  ancestors,
  declarationOf,
  fillPattern,
  globRegex,
  type Model,
  openedOf,
  type ModuleView,
  type View,
} from './resolve.ts';

export interface Grant {
  owner: string;
  ref?: string;
  files: ReadonlySet<string>;
  package?: string;
  declared?: RefData;
  via?: readonly RefData[];
}

export const grantText = ({ owner, ref }: Grant): string => (ref === undefined ? owner : `${owner} uses ${ref}`);

export type Refusal =
  | { reason: 'private'; hiddenBy: ModuleView }
  | { reason: 'above' }
  | { reason: 'not-in-dependencies' }
  | { reason: 'test' };

export type Verdict = { allowed: true; grant: Grant } | ({ allowed: false } & Refusal);

export interface Verdicts {
  reach(file: string): readonly Grant[] | undefined;
  grants(module: ModuleView, view?: View): readonly Grant[];
  exposes(module: ModuleView): ExposesData;
  surface(module: ModuleView, name?: string, view?: View): ReadonlySet<string>;
  verdict(from: string, to: string): Verdict | undefined;
  files(module: ModuleView, ref: RefData, view?: View): ReadonlySet<string>;
  describe(module: ModuleView, ref: RefData): string;
}

const none: ReadonlySet<string> = new Set();

const union = (sets: Iterable<ReadonlySet<string>>): Set<string> => {
  const all = new Set<string>();
  for (const set of sets) for (const file of set) all.add(file);
  return all;
};

interface State {
  config: ConfigData;
  model: Model;
  surfaces: Map<string, ReadonlySet<string>>;
  reaches: Map<string, readonly Grant[]>;
}

export const verdicts = (config: ConfigData, model: Model): Verdicts => {
  const state: State = { config, model, surfaces: new Map(), reaches: new Map() };
  return {
    reach: (file) => reach(state, file),
    grants: (module, view = 'production') => using(state, module, view),
    exposes: (module) => exposes(state, module),
    surface: (module, name, view = 'production') => surface(state, module, name, view),
    verdict: (from, to) => verdict(state, from, to),
    files: (module, ref, view = 'production') => resolve(state, module, ref, view),
    describe: (module, ref) => describe(state, module, ref),
  };
};

const exposes = ({ config }: State, module: ModuleView): ExposesData => {
  if (!module.parent) return { kind: 'none' };
  if (module.kind === 'dir') return exposesOf(archetypeOf(config, module)!);
  return exposesOf(declarationOf(config, module) as FilesModuleData | TestModuleData);
};

const testExposes = ({ config }: State, module: ModuleView): Record<string, RefData[]> =>
  (module.kind === 'dir' && archetypeOf(config, module)!.testExposes) || {};

const surface = (state: State, module: ModuleView, name: string | undefined, view: View): ReadonlySet<string> => {
  const key = `${module.id}\0${name ?? ''}\0${view}`;
  let files = state.surfaces.get(key);
  if (!files) {
    files = view === 'test' ? testSurface(state, module, name) : exposed(state, module, name);
    state.surfaces.set(key, files);
  }
  return files;
};

const testSurface = (state: State, module: ModuleView, name: string | undefined): ReadonlySet<string> => {
  const declared = testExposes(state, module);
  const refs = name === undefined ? Object.values(declared).flat() : (declared[name] ?? []);
  const production = name === undefined || !(name in declared) || isSurface(state, module, name);
  return union([
    production ? surface(state, module, name, 'production') : none,
    ...refs.map((ref) => resolve(state, module, ref, 'test')),
  ]);
};

const isSurface = (state: State, module: ModuleView, name: string): boolean => {
  const declared = exposes(state, module);
  return declared.kind === 'surfaces' && name in declared.surfaces;
};

const exposed = (state: State, module: ModuleView, name: string | undefined): ReadonlySet<string> => {
  const declared = exposes(state, module);
  if (declared.kind === 'surfaces') {
    const refs = name === undefined ? Object.values(declared.surfaces).flat() : (declared.surfaces[name] ?? []);
    return union(refs.map((ref) => resolve(state, module, ref, 'production')));
  }
  if (declared.kind === 'none') return none;
  const all = union([
    new Set(module.files),
    ...module.children
      .filter((child) => module.test || !child.test)
      .map((child) => surface(state, child, undefined, 'production')),
  ]);
  if (declared.kind === 'all') return all;
  const patterns = declared.patterns.flatMap((pattern) => fillPattern(pattern, module.captures) ?? []);
  const inside = (file: string) => (module.dir === '' ? file : file.slice(module.dir.length + 1));
  return new Set([...all].filter((file) => patterns.some((pattern) => globRegex(pattern).test(inside(file)))));
};

const resolve = (state: State, module: ModuleView, ref: RefData, view: View): ReadonlySet<string> =>
  union(concreteAll(state.config, module, ref, view).map((found) => filesOf(state, found, view)));

const filesOf = (state: State, { holder, ref }: Concrete, view: View): ReadonlySet<string> =>
  ref.kind !== 'module'
    ? none
    : union(
        holder.children
          .filter((child) => child.name === ref.module)
          .map((child) => surface(state, child, ref.surface, view)),
      );

const describe = (state: State, module: ModuleView, ref: RefData, view: View = 'production'): string => {
  if (ref.kind !== 'required') return show(ref);
  const { instance } = [module, ...ancestors(module)][ref.up ?? 0]!;
  const found = concrete(state.config, module, ref, view);
  const group = concreteAll(state.config, module, ref, view)[0]?.via.find((bound) => bound.group)?.group?.at;
  const bound = found ? ` = ${show(found.ref)} in ${found.holder.id}` : group ? ` = ${group}` : '';
  return `${show(ref)} (input of ${instance.id}${bound})`;
};

const grants = (state: State, holder: ModuleView, owner: string, refs: readonly RefData[], view: View): Grant[] =>
  refs.flatMap((ref) => {
    const granted = {
      owner,
      ref: describe(state, holder, ref, view),
      declared: (ref.kind === 'package' ? undefined : ref.written) ?? ref,
    };
    const found = concreteAll(state.config, holder, ref, view);
    if (found.length === 0) return [{ ...granted, files: none }];
    return found.map((at) => ({
      ...granted,
      files: filesOf(state, at, view),
      ...(at.ref.kind === 'package' ? { package: at.ref.pattern } : {}),
      ...(at.via.length > 0 ? { via: at.via } : {}),
    }));
  });

const reach = (state: State, file: string): readonly Grant[] | undefined => {
  const module = state.model.moduleOf(file);
  if (!module || module.looseFiles.includes(file)) return undefined;
  let found = state.reaches.get(module.id);
  if (!found) {
    found = module.test ? testReach(state, module) : productionReach(state, module);
    state.reaches.set(module.id, found);
  }
  return found;
};

const productionReach = (state: State, module: ModuleView): Grant[] => [
  { owner: `own module ${module.id}`, files: new Set(module.files) },
  ...module.children
    .filter((child) => !child.test)
    .map((child) => ({ owner: module.id, ref: child.id, files: surface(state, child, undefined, 'production') })),
  ...using(state, module, 'production'),
];

const testReach = (state: State, module: ModuleView): Grant[] => [
  { owner: `own module ${module.id}`, files: new Set(module.files) },
  ...module.children.map((child) => ({
    owner: module.id,
    ref: child.id,
    files: surface(state, child, undefined, 'test'),
  })),
  ...inherited(state, module),
];

const inherited = (state: State, module: ModuleView): Grant[] => {
  return [
    ...openedOf(state.config, module).flatMap((opened) => opens(state, module, opened)),
    ...using(state, module, 'test'),
    ...extras(state, module),
  ];
};

const extras = (state: State, module: ModuleView): Grant[] => {
  const instance = module.parent!;
  const declared = declarationOf(state.config, instance);
  if (instance.test || declared?.kind !== 'dir' || !instance.parent) return [];
  const required = new Set(archetypeOf(state.config, instance)!.testRequires ?? []);
  const owner = `${instance.parent.archetype}.${declared.name}.test.dependencies`;
  const added = (bound: Record<string, RefData | RefData[]> | undefined) =>
    Object.entries(bound ?? {})
      .filter(([name]) => !required.has(name))
      .flatMap(([, refs]) => [refs].flat());
  return grants(
    state,
    instance.parent,
    owner,
    [...added(declared.testInputs), ...added(declared.testGroupInputs)],
    'test',
  );
};

const opens = (state: State, module: ModuleView, opened: OfData): Grant[] =>
  openedModules(state, module.parent!, opened).flatMap((target) => [
    { owner: module.id, ref: target.id, files: new Set(target.files) },
    ...target.children
      .filter((child) => target.test || !child.test)
      .map((child) => ({ owner: target.id, ref: child.id, files: surface(state, child, undefined, 'test') })),
    ...using(state, target, 'test'),
  ]);

const openedModules = (state: State, holder: ModuleView, opened: OfData): ModuleView[] => {
  if (opened.kind === 'self') return [holder];
  const found = concrete(state.config, holder, opened.ref, 'test');
  if (!found || found.ref.kind !== 'module') return [];
  const { module } = found.ref;
  return opened.path.reduce(
    (at, name) => at.flatMap((parent) => parent.children.filter((child) => child.name === name)),
    found.holder.children.filter((child) => child.name === module),
  );
};

const using = (state: State, module: ModuleView, view: View): Grant[] => {
  const declared = declarationOf(state.config, module);
  if (!declared) return [];
  const owner = module.kind === 'dir' ? `${module.parent!.archetype}.${declared.name}` : declared.name;
  return grants(state, module.parent!, owner, declared.using, view);
};

const verdict = (state: State, from: string, to: string): Verdict | undefined => {
  const granted = reach(state, from);
  const target = state.model.moduleOf(to);
  if (!granted || !target) return undefined;
  if (state.model.isTest(to) && !state.model.isTest(from)) return { allowed: false, reason: 'test' };
  const grant = granted.find((candidate) => candidate.files.has(to));
  if (grant) return { allowed: true, grant };
  const view = state.model.isTest(from) ? 'test' : 'production';
  return { allowed: false, ...refusal(state, state.model.moduleOf(from)!, target, to, view) };
};

const refusal = (state: State, source: ModuleView, target: ModuleView, to: string, view: View): Refusal => {
  const above = new Set(ancestors(source));
  if (above.has(target)) return { reason: 'above' };
  if (target.kind !== 'dir' && !areSiblings(target, source) && above.has(target.parent!)) return { reason: 'above' };
  for (let at = target; !above.has(at) && at !== source; at = at.parent!)
    if (!surface(state, at, undefined, view).has(to)) return { reason: 'private', hiddenBy: at };
  return { reason: 'not-in-dependencies' };
};
