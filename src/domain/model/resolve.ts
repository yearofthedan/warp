import { ConfigError } from '../errors/configError.ts';
import {
  type ArchetypeData,
  type ConfigData,
  type DirModuleData,
  type ExposesData,
  type TestModuleData,
  type OfData,
  type ModuleData,
  type ModuleRefData,
  type RefData,
  type RequiredRefData,
  isTestData,
} from '../config/data.ts';
import { inheritedAt } from './inherited.ts';

export interface Folders {
  folders(dir: string): string[];
  exists(path: string): boolean;
}

export interface ModuleView {
  id: string;
  name?: string;
  kind: 'dir' | 'files' | 'test';
  test?: true;
  public?: true;
  dir: string;
  archetype?: string;
  description?: string;
  inherited?: string[];
  captures: Record<string, string>;
  parent?: ModuleView;
  readonly instance: ModuleView;
  children: ModuleView[];
  files: string[];
  looseFiles: string[];
}

export interface Model {
  root: ModuleView;
  modules: ModuleView[];
  archetypeDescriptions: Record<string, string>;
  moduleOf(file: string): ModuleView | undefined;
  isTest(file: string): boolean;
}

export type View = 'production' | 'test';

export const archetypeOf = (config: ConfigData, at: { archetype?: string }): ArchetypeData | undefined =>
  at.archetype === undefined ? undefined : config.archetypes[at.archetype];

export const declarationOf = (config: ConfigData, module: ModuleView): ModuleData | undefined =>
  linesOf(config, module)?.data;

export const isWrittenAs = (config: ConfigData, module: ModuleView, line: ModuleData): boolean =>
  linesOf(config, module)?.lines.includes(line) === true;

const linesOf = (
  config: ConfigData,
  { parent, name }: ModuleView,
): { data: ModuleData; lines: ModuleData[] } | undefined => {
  if (!parent) return undefined;
  const inherited = inheritedAt(config, parent).get(name!);
  if (inherited) return inherited;
  const data = archetypeOf(config, parent)!.modules.find((written) => written.name === name);
  return data && { data, lines: [data] };
};

export const openedOf = (config: ConfigData, tests: ModuleView): readonly OfData[] =>
  (declarationOf(config, tests) as { of?: OfData[] }).of ?? [];

export const isPublic = (model: Model, module: ModuleView, exposes: ExposesData): boolean =>
  module.public === true || (module.parent === model.root && exposes.kind === 'files' && exposes.entry === true);

export const areSiblings = (a: ModuleView, b: ModuleView): boolean => a.parent === b.parent;

const bindingOf = (config: ConfigData, holder: ModuleView, name: string, view: View): RefData | undefined => {
  const declared = declarationOf(config, holder.instance) as DirModuleData | undefined;
  return (view === 'test' ? declared?.testInputs?.[name] : undefined) ?? declared?.inputs?.[name];
};

export interface Concrete {
  holder: ModuleView;
  ref: RefData;
  via: RefData[];
}

const namedFrom = (holder: ModuleView, { up = 0 }: ModuleRefData | RequiredRefData): ModuleView | undefined => {
  let at: ModuleView | undefined = holder;
  for (let left = up; left > 0 && at; left -= 1) at = at.parent;
  return at;
};

export const concrete = (config: ConfigData, holder: ModuleView, ref: RefData, view: View): Concrete | undefined => {
  if (ref.kind === 'module') {
    const at = namedFrom(holder, ref);
    return at && { holder: at, ref: { ...ref, up: 0 }, via: [] };
  }
  if (ref.kind === 'package') return { holder, ref, via: [] };
  const { instance } = namedFrom(holder, ref)!;
  const bound = bindingOf(config, instance, ref.name, view);
  if (!bound || !instance.parent) return undefined;
  const surface = ref.surface ?? (bound.kind === 'package' ? undefined : bound.surface);
  const found = concrete(config, instance.parent, bound.kind === 'package' ? bound : { ...bound, surface }, view);
  return found && { ...found, via: [bound, ...found.via] };
};

export const groupBindingOf = (
  config: ConfigData,
  holder: ModuleView,
  name: string,
  view: View,
): RefData[] | undefined => {
  const declared = declarationOf(config, holder.instance) as DirModuleData | undefined;
  return (view === 'test' ? declared?.testGroupInputs?.[name] : undefined) ?? declared?.groupInputs?.[name];
};

export const concreteAll = (config: ConfigData, holder: ModuleView, ref: RefData, view: View): Concrete[] => {
  if (ref.kind !== 'required') return [concrete(config, holder, ref, view) ?? []].flat();
  const { instance } = namedFrom(holder, ref)!;
  const group = groupBindingOf(config, instance, ref.name, view);
  const outside = instance.parent;
  if (!group || !outside) {
    const bound = bindingOf(config, instance, ref.name, view);
    if (bound?.kind !== 'required' || !outside) return [concrete(config, holder, ref, view) ?? []].flat();
    const surface = ref.surface ?? bound.surface;
    const next: RefData = surface === undefined ? bound : { ...bound, surface };
    return concreteAll(config, outside, next, view).map((found) => ({ ...found, via: [bound, ...found.via] }));
  }
  return group.flatMap((member) =>
    concreteAll(config, outside, member, view).map((found) => ({ ...found, via: [member, ...found.via] })),
  );
};

export const modulesNamed = (config: ConfigData, holder: ModuleView, ref: RefData): ModuleView[] => {
  const found = concrete(config, holder, ref, 'production');
  if (!found || found.ref.kind !== 'module') return [];
  const { module } = found.ref;
  return found.holder.children.filter((child) => child.name === module);
};

interface Claim {
  module: DirModuleData;
  path: string;
  archetype: ArchetypeData;
  dir: string;
  captures: Record<string, string>;
  rank: number[];
}

interface Resolution {
  config: ConfigData;
  folders: Folders;
  byDir: Map<string, ModuleView>;
  errors: Set<string>;
}

export const rootId = '(root)';

const placeholders = /\{(\w+)\}/g;

const asWritten = (path: string): string => path.replaceAll('{name}', '*');

const join = (dir: string, name: string): string => (dir === '' ? name : `${dir}/${name}`);
const folderName = (dir: string): string => dir.slice(dir.lastIndexOf('/') + 1);
const parentDir = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), 0));

const fill = (pattern: string, captures: Record<string, string>): { filled: string } | { missing: string } => {
  const missing = [...pattern.matchAll(placeholders)].find(([, key]) => !Object.hasOwn(captures, key!))?.[1];
  if (missing !== undefined) return { missing };
  return { filled: pattern.replace(placeholders, (_, key: string) => captures[key]!) };
};

export const fillPattern = (pattern: string, captures: Record<string, string>): string | undefined => {
  const filled = fill(pattern, captures);
  return 'filled' in filled ? filled.filled : undefined;
};

export const resolveModel = (config: ConfigData, folders: Folders, files: readonly string[]): Model => {
  const resolution: Resolution = { config, folders, byDir: new Map(), errors: new Set() };
  const rootArchetype = config.archetypes[config.root]!;
  const root = build(resolution, {
    dir: '',
    archetype: rootArchetype,
    captures: {},
    marks: rootArchetype.description === undefined ? {} : { description: rootArchetype.description },
  });
  const moduleOf = new Map<string, ModuleView>();
  for (const file of [...files].sort()) moduleOf.set(file, assign(resolution, file));
  if (resolution.errors.size > 0) throw new ConfigError([...resolution.errors].join('\n'));
  order(config, root);
  return {
    root,
    modules: [...walk(root)],
    archetypeDescriptions: Object.fromEntries(
      Object.values(config.archetypes).flatMap(({ name, description }) =>
        name === config.root || description === undefined ? [] : [[name, description]],
      ),
    ),
    moduleOf: (file) => moduleOf.get(file),
    isTest: (file) => moduleOf.get(file)?.test === true,
  };
};

const assign = (resolution: Resolution, file: string): ModuleView => {
  const folder = deepest(resolution.byDir, file);
  const module =
    claimOf(resolution, folder, file) ?? inheritedClaim(resolution, folder, file) ?? place(resolution, folder, file);
  module.files.push(file);
  return module;
};

const walk = function* (module: ModuleView): Generator<ModuleView> {
  yield module;
  for (const child of module.children) yield* walk(child);
};

const order = (config: ConfigData, module: ModuleView) => {
  if (module.archetype === undefined) return;
  const archetype = config.archetypes[module.archetype]!;
  const declared = [...new Set([...archetype.modules.map((data) => data.name), ...inheritedAt(config, module).keys()])];
  module.children.sort((a, b) => declared.indexOf(a.name!) - declared.indexOf(b.name!) || a.dir.localeCompare(b.dir));
  for (const child of module.children) order(config, child);
};

const place = (resolution: Resolution, folder: ModuleView, file: string): ModuleView => {
  const archetype = resolution.config.archetypes[folder.archetype!]!;
  const production = archetype.modules.filter((module) => module.kind !== 'test');
  if (production.length === 0 || isEntry(archetype, folder, file)) return folder;
  const name = filesModule(resolution, folder, archetype, production, file);
  if (name === undefined) {
    folder.looseFiles.push(file);
    return folder;
  }
  return childModule(resolution, folder, name, 'files');
};

const isEntry = (archetype: ArchetypeData, folder: ModuleView, file: string): boolean => {
  const { exposes } = archetype;
  if (exposes?.kind !== 'files' || !exposes.entry) return false;
  const path = folder.dir === '' ? file : file.slice(folder.dir.length + 1);
  return exposes.patterns.some((pattern) => {
    const filled = fillPattern(pattern, folder.captures);
    return filled !== undefined && globRegex(filled).test(path);
  });
};

type Marks = Pick<ModuleView, 'test' | 'public' | 'description'>;

const marksOf = (declared: ModuleData, archetype?: ArchetypeData): Marks => {
  const test = isTestData(declared);
  const offered = !test && ((declared.kind !== 'test' && declared.public) || archetype?.public);
  return {
    ...(test ? { test } : {}),
    ...(offered ? { public: true } : {}),
    ...(declared.description === undefined ? {} : { description: declared.description }),
  };
};

const childModule = ({ config }: Resolution, folder: ModuleView, name: string, kind: 'files' | 'test'): ModuleView => {
  const id = `${folder.id}:${name}`;
  let module = folder.children.find((child) => child.id === id);
  if (!module) {
    const inherited = inheritedAt(config, folder).get(name);
    const own = `${folder.archetype}.${name}`;
    const declared = inherited?.data ?? archetypeOf(config, folder)!.modules.find((written) => written.name === name)!;
    module = {
      id,
      name,
      kind,
      ...marksOf(declared),
      ...(inherited?.written.some((line) => line !== own) ? { inherited: inherited.written } : {}),
      dir: folder.dir,
      captures: folder.captures,
      parent: folder,
      children: [],
      files: [],
      looseFiles: [],
      instance: folder.instance,
    };
    folder.children.push(module);
  }
  return module;
};

const claimOf = (resolution: Resolution, folder: ModuleView, file: string): ModuleView | undefined => {
  for (let at: ModuleView | undefined = folder; at; at = at.parent) {
    const claimed = testClaim(resolution, at, file, ownTests(resolution, at));
    if (claimed) return claimed;
    if (at.test) return at;
  }
  return undefined;
};

const ownTests = ({ config }: Resolution, level: ModuleView): TestModuleData[] =>
  archetypeOf(config, level)!.modules.filter(
    (declared): declared is TestModuleData =>
      declared.kind === 'test' && !declared.inherited && !inheritedAt(config, level).has(declared.name),
  );

const inheritedClaim = (resolution: Resolution, folder: ModuleView, file: string): ModuleView | undefined =>
  testClaim(
    resolution,
    folder,
    file,
    [...inheritedAt(resolution.config, folder).values()].map(({ data }) => data),
  );

const testClaim = (
  resolution: Resolution,
  level: ModuleView,
  file: string,
  tests: readonly TestModuleData[],
): ModuleView | undefined => {
  const claims = tests.flatMap((declared) => {
    const score = locates(level, declared.patterns, file);
    return score === undefined ? [] : [{ name: declared.name, score }];
  });
  if (claims.length === 0) return undefined;
  const best = claims.reduce((top, claim) => (claim.score > top.score ? claim : top));
  const tied = claims.filter((claim) => claim !== best && claim.score === best.score);
  if (tied.length > 0)
    resolution.errors.add(
      `${file}: claimed by ${level.archetype}'s test modules ${[best, ...tied].map((claim) => claim.name).join(' and ')}, which are equally specific; narrow one of their patterns`,
    );
  return childModule(resolution, level, best.name, 'test');
};

const locates = (module: ModuleView, patterns: readonly string[], file: string): number | undefined => {
  const path = module.dir === '' ? file : file.slice(module.dir.length + 1);
  const scores = patterns.flatMap((pattern) => {
    const filled = fillPattern(pattern, module.captures);
    if (filled === undefined) return [];
    return globRegex(filled).test(path) ? [specificity(filled)] : [];
  });
  return scores.length === 0 ? undefined : Math.max(...scores);
};

interface Found {
  dir: string;
  archetype: ArchetypeData;
  captures: Record<string, string>;
  parent?: ModuleView;
  name?: string;
  marks: Marks;
}

const pathOf = (module: ModuleView): string =>
  module.parent?.name === undefined ? module.name! : `${pathOf(module.parent)}.${module.name}`;

const build = (resolution: Resolution, { dir, archetype, captures, parent, name, marks }: Found): ModuleView => {
  const module: ModuleView = {
    id: dir === '' ? rootId : dir,
    ...(name === undefined ? {} : { name }),
    kind: 'dir',
    ...marks,
    dir,
    archetype: archetype.name,
    captures,
    ...(parent === undefined ? {} : { parent }),
    children: [],
    files: [],
    looseFiles: [],
    get instance(): ModuleView {
      return archetype.inline && !archetype.fence && parent ? parent.instance : module;
    },
  };
  resolution.byDir.set(dir, module);
  for (const [childDir, claims] of [...claimsIn(resolution, module, archetype)].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const winner = mostSpecific(resolution, archetype, childDir, claims);
    const existing = resolution.byDir.get(childDir);
    if (existing) {
      const found = module.name === undefined ? winner.module.name : `${pathOf(module)}.${winner.module.name}`;
      resolution.errors.add(
        `${childDir}: found as a module of ${found} and of ${pathOf(existing)}; one folder is one module`,
      );
      continue;
    }
    module.children.push(
      build(resolution, {
        dir: childDir,
        archetype: winner.archetype,
        captures: winner.captures,
        parent: module,
        name: winner.module.name,
        marks: marksOf(winner.module, winner.archetype),
      }),
    );
  }
  return module;
};

const claimsIn = (resolution: Resolution, module: ModuleView, archetype: ArchetypeData): Map<string, Claim[]> => {
  const claims = new Map<string, Claim[]>();
  for (const declared of archetype.modules) {
    if (declared.kind !== 'dir') continue;
    for (const claim of claimsOf(resolution, module, declared))
      claims.set(claim.dir, [...(claims.get(claim.dir) ?? []), claim]);
  }
  return claims;
};

const claimsOf = (resolution: Resolution, module: ModuleView, declared: DirModuleData): Claim[] => {
  const child = archetypeOf(resolution.config, declared)!;
  return declared.paths.flatMap((path) =>
    matchFolders(resolution.folders, module.dir, path).flatMap((match) => {
      const inherited = child.inline ? { ...module.captures, ...match.captures } : { name: folderName(match.dir) };
      const captures = identify(resolution, child, match.dir, inherited);
      return captures ? [{ module: declared, path, archetype: child, ...match, captures }] : [];
    }),
  );
};

const matchFolders = (folders: Folders, base: string, path: string) => {
  let found = [{ dir: base, captures: {} as Record<string, string>, rank: [] as number[] }];
  for (const segment of path.split('/')) {
    const capture = segment.startsWith('{') ? segment.slice(1, -1) : undefined;
    found = found.flatMap(({ dir, captures, rank }) =>
      folders
        .folders(dir)
        .filter((name) => capture !== undefined || name === segment)
        .map((name) => ({
          dir: join(dir, name),
          captures: capture === undefined ? captures : { ...captures, [capture]: name },
          rank: [...rank, capture === undefined ? 1 : 0],
        })),
    );
  }
  return found;
};

const identify = (
  resolution: Resolution,
  archetype: ArchetypeData,
  dir: string,
  captures: Record<string, string>,
): Record<string, string> | undefined => {
  const how = archetype.identify;
  if (how === undefined) return captures;
  const marker = fill(how.marker, captures);
  if ('missing' in marker) {
    resolution.errors.add(
      `${dir}: ${archetype.name}'s marker '${how.marker}' names {${marker.missing}}, which its dir path doesn't capture`,
    );
    return undefined;
  }
  return resolution.folders.exists(join(dir, marker.filled)) ? captures : undefined;
};

const compareRanks = (a: readonly number[], b: readonly number[]): number => {
  const index = a.findIndex((value, at) => value !== b[at]);
  return index < 0 ? 0 : a[index]! - b[index]!;
};

const mostSpecific = (resolution: Resolution, archetype: ArchetypeData, dir: string, claims: Claim[]): Claim => {
  const best = claims.reduce((top, claim) => (compareRanks(claim.rank, top.rank) > 0 ? claim : top));
  const tied = claims.filter((claim) => claim.module !== best.module && compareRanks(claim.rank, best.rank) === 0);
  if (tied.length > 0) {
    const names = [best, ...tied].map((claim) => `${claim.module.name} ('${asWritten(claim.path)}')`).join(' and ');
    resolution.errors.add(
      `${dir}: ${archetype.name}'s dir modules ${names} are equally specific; narrow one of the paths`,
    );
  }
  return best;
};

const deepest = (byDir: ReadonlyMap<string, ModuleView>, file: string): ModuleView => {
  for (let dir = parentDir(file); ; dir = parentDir(dir)) {
    const module = byDir.get(dir);
    if (module) return module;
  }
};

const filesModule = (
  resolution: Resolution,
  module: ModuleView,
  archetype: ArchetypeData,
  candidates: readonly ModuleData[],
  file: string,
): string | undefined => {
  const path = module.dir === '' ? file : file.slice(module.dir.length + 1);
  const matches: { module: string; pattern: string; score: number }[] = [];
  for (const declared of candidates) {
    if (declared.kind !== 'files') continue;
    for (const pattern of declared.patterns) {
      const filled = fill(pattern, module.captures);
      if ('missing' in filled) {
        resolution.errors.add(
          `${archetype.name}.${declared.name}.files: '${pattern}' names {${filled.missing}}, which ${module.id} doesn't capture`,
        );
      } else if (globRegex(filled.filled).test(path))
        matches.push({ module: declared.name, pattern, score: specificity(filled.filled) });
    }
  }
  if (matches.length === 0) return undefined;
  const best = matches.reduce((top, match) => (match.score > top.score ? match : top));
  const tied = matches.filter((match) => match.module !== best.module && match.score === best.score);
  if (tied.length > 0) resolution.errors.add(`${file}: ${archetype.name}'s ${tie([best, ...tied])}`);
  return best.module;
};

const tie = (clash: readonly { module: string; pattern: string }[]): string => {
  const names = clash.map((match) => `${match.module} ('${match.pattern}')`).join(' and ');
  const folders = clash.every((match) => match.pattern.endsWith('/**'));
  const fix = folders ? 'declare the folders with dir, where the deeper folder wins' : 'narrow one of the patterns';
  return `files modules ${names} are equally specific; ${fix}`;
};

export const specificity = (pattern: string): number => {
  if (!pattern.includes('*')) return Number.POSITIVE_INFINITY;
  if (pattern === '**') return -1;
  return pattern.length - pattern.lastIndexOf('*') - 1;
};

const globCache = new Map<string, RegExp>();

export const globRegex = (pattern: string): RegExp => {
  const cached = globCache.get(pattern);
  if (cached) return cached;
  let source = '';
  for (let at = 0; at < pattern.length; at += 1) {
    if (pattern.startsWith('**/', at)) {
      source += '(?:.*/)?';
      at += 2;
    } else if (pattern.startsWith('**', at)) {
      source += '.*';
      at += 1;
    } else if (pattern[at] === '*') source += '[^/]*';
    else source += pattern[at]!.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  const regex = new RegExp(`^${source}$`);
  globCache.set(pattern, regex);
  return regex;
};

export const ancestors = function* (module: ModuleView): Generator<ModuleView> {
  for (let at = module.parent; at; at = at.parent) yield at;
};

export const subtree = (module: ModuleView): ModuleView[] => [module, ...module.children.flatMap(subtree)];
