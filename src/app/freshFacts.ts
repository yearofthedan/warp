import type { CachedFacts, CachedFile, CurrentFiles, Shape, ShapesOf } from './ports.ts';

export const freshFacts = (
  cached: CachedFacts | undefined,
  current: CurrentFiles,
  shapesOf: ShapesOf,
): Map<string, CachedFile> => {
  if (!cached || cached.digest !== current.digest) return new Map();
  const before = new Map(Object.entries(cached.files));
  const changed = [...new Set([...before.keys(), ...current.hashes.keys()])].filter(
    (file) => before.get(file)?.hash !== current.hashes.get(file),
  );
  if (changed.some(isDeclarationFile)) return new Map();
  const shapes = shapesOf(changed.filter((file) => current.hashes.has(file)));
  if (changed.some((file) => shapes.get(file)?.global !== before.get(file)?.shape?.global)) return new Map();
  const reshaped = changed.filter((file) => !keepsShape(before.get(file)?.shape, shapes.get(file)));
  const moved = reresolved(before, current.hashes);
  const importers = importersOf([...reshaped, ...moved], before);
  const stale = new Set([...changed, ...moved, ...importers, ...syntaxReadersOf(new Set(changed), before)]);
  const fresh = new Map<string, CachedFile>();
  for (const [file, entry] of before)
    if (entry.facts && !stale.has(file) && current.hashes.has(file)) fresh.set(file, entry);
  return fresh;
};

const isDeclarationFile = (file: string): boolean => file.endsWith('.d.ts');

const keepsShape = (before: Shape | undefined, now: Shape | undefined): boolean =>
  before !== undefined && before.hash === now?.hash;

const syntaxReadersOf = (files: ReadonlySet<string>, before: ReadonlyMap<string, CachedFile>): string[] =>
  [...before].flatMap(([reader, { syntaxOf = [] }]) => (syntaxOf.some((file) => files.has(file)) ? [reader] : []));

const reresolved = (before: ReadonlyMap<string, CachedFile>, hashes: ReadonlyMap<string, string>): string[] => {
  const moved = [...before.keys(), ...hashes.keys()].filter((file) => before.has(file) !== hashes.has(file));
  const names = new Set(moved.flatMap(namesOf));
  return [...before].flatMap(([file, { specifiers = [] }]) =>
    specifiers.some((specifier) => names.has(specifierName(specifier))) ? [file] : [],
  );
};

const namesOf = (file: string): string[] => {
  const [name, ...dirs] = file.split('/').reverse() as [string, ...string[]];
  const stem = name.replace(/\.[^.]*$/, '');
  return stem === 'index' && dirs[0] ? [stem, dirs[0]] : [stem];
};

const specifierName = (specifier: string): string => {
  const name = specifier.split('/').at(-1)!;
  return name === '' || name === '.' || name === '..' ? 'index' : name.replace(/\.[cm]?[jt]sx?$/, '');
};

const importersOf = (seeds: readonly string[], before: ReadonlyMap<string, CachedFile>): Set<string> => {
  const importers = reverseImports(before);
  const found = new Set(seeds.flatMap((file) => [...(importers.get(file) ?? [])]));
  for (const file of found) for (const importer of importers.get(file) ?? []) found.add(importer);
  return found;
};

const reverseImports = (before: ReadonlyMap<string, CachedFile>): Map<string, Set<string>> => {
  const importers = new Map<string, Set<string>>();
  for (const [file, { facts, declaredIn = [] }] of before)
    for (const target of [...declaredIn, ...(facts?.imports ?? []).flatMap(({ to, via = to }) => [to, via])])
      importers.set(target, (importers.get(target) ?? new Set()).add(file));
  return importers;
};
