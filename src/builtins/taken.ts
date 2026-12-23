import type { Declared, FileFacts, ImportEdge } from '../domain/facts/facts.ts';
import type { Verdicts } from '../domain/model/reach.ts';
import { isPublic, type Model } from '../domain/model/resolve.ts';

export type Taken = (declared: Declared) => boolean;
type ByPath = ReadonlyMap<string, FileFacts>;

export const takenBy = (users: readonly FileFacts[], offered: readonly string[], byPath: ByPath): Taken => {
  const expand = expander(byPath);
  const taken = new Set([...offered.map(wholeFile), ...users.flatMap(usesIn)].flatMap(expand));
  return (declared) => taken.has(keyOf(declared));
};

export const offeredOutside = (model: Model, verdicts: Verdicts): string[] =>
  model.modules
    .filter((module) => isPublic(model, module, verdicts.exposes(module)))
    .flatMap((module) => [...verdicts.surface(module)]);

const keyOf = ({ file, name }: Declared): string => `${file}#${name}`;

const wholeFile = (file: string): Declared => ({ file, name: '*' });

const usesIn = ({ imports, chains }: FileFacts): Declared[] => [
  ...imports.filter(isUse).flatMap(namesIn),
  ...chains.flatMap(({ root }) => root ?? []),
];

const isUse = (edge: ImportEdge): boolean => !edge.reExport || (edge.typeOnly && !passesOnAll(edge));

const passesOnAll = ({ reExport, names }: ImportEdge): boolean => reExport === true && names.length === 0;

const namesIn = ({ to, names }: ImportEdge): Declared[] =>
  names.length === 0 ? [wholeFile(to)] : names.map((name) => ({ file: to, name }));

const expander = (byPath: ByPath) => {
  const seen = new Set<string>();
  const expand = (use: Declared): string[] => {
    if (use.name !== '*') return [keyOf(use)];
    const file = byPath.get(use.file);
    if (!file || seen.has(use.file)) return [];
    seen.add(use.file);
    return [
      ...file.exports.map(({ declared }) => declared),
      ...file.imports.filter(passesOnAll).map(({ to }) => wholeFile(to)),
    ].flatMap(expand);
  };
  return expand;
};
