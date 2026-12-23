import { ConfigError } from '../domain/errors/configError.ts';
import type { ClassFacts, Declared, FileFacts, Method } from '../domain/facts/facts.ts';
import type { ProjectContext } from '../domain/rules/rule.ts';
import { offeredOutside, type Taken, takenBy } from './taken.ts';

export type CalledBy = 'nothing' | 'own-class' | 'tests';

export interface UnusedMethod {
  path: string;
  cls: ClassFacts;
  method: Method;
  calledBy: CalledBy;
  isOverridden: boolean;
}

export interface MethodOptions {
  ignore: string[];
}

export const methodDefaults: MethodOptions = { ignore: [] };

export const methodOptions = ({ ignore, ...rest }: Record<string, unknown>, at: string): MethodOptions => {
  const unknown = Object.keys(rest);
  if (unknown.length > 0) throw new ConfigError(`${at}: unknown key ${unknown.join(', ')}`);
  if (!Array.isArray(ignore) || ignore.some((name) => typeof name !== 'string'))
    throw new ConfigError(`${at}.ignore: expected a list of method names`);
  return { ignore: ignore as string[] };
};

export const methodsUnusedOutside = ({
  model,
  verdicts,
  project: { files },
  atFile,
}: ProjectContext<MethodOptions>): UnusedMethod[] => {
  const offered = takenBy([], offeredOutside(model, verdicts), new Map(files.map((file) => [file.path, file])));
  const places = placesByName(files, model.isTest);
  const overridden = overriddenIn(files);
  return files.flatMap((file) => {
    const { path } = file;
    const { on, options } = atFile(path);
    if (!on) return [];
    return file.classes
      .filter((cls) => !isOffered(file, cls, offered))
      .flatMap((cls) =>
        cls.methods
          .filter(({ name, declaredBy }) => declaredBy !== 'library' && !options.ignore.includes(name))
          .flatMap((method) => {
            const calledBy = callersOf(cls, { file: path, test: model.isTest(path) }, places.get(method.name));
            const isOverridden = overridden.has(memberKey({ file: path, name: cls.name, member: method.name }));
            return calledBy ? [{ path, cls, method, calledBy, isOverridden }] : [];
          }),
      );
  });
};

const memberKey = ({ file, name, member }: Declared): string => `${file}#${name}#${member}`;

const overriddenIn = (files: readonly FileFacts[]): Set<string> =>
  new Set(
    files.flatMap(({ classes }) =>
      classes.flatMap(({ methods }) => methods.flatMap(({ overrides }) => (overrides ? memberKey(overrides) : []))),
    ),
  );

interface Place {
  file: string;
  line: number;
  test: boolean;
}

const placesByName = (files: readonly FileFacts[], isTest: (path: string) => boolean): Map<string, Place[]> =>
  Map.groupBy(
    files.flatMap(({ path, mentions }) =>
      mentions.map(({ name, line }) => ({ name, file: path, line, test: isTest(path) })),
    ),
    ({ name }) => name,
  );

const isOffered = ({ path, exports }: FileFacts, { name, line }: ClassFacts, offered: Taken): boolean =>
  offered({ file: path, name }) ||
  exports.some(({ declared, line: at }) => declared.name === 'default' && at === line && offered(declared));

const callersOf = (
  { line, endLine }: ClassFacts,
  { file, test }: Omit<Place, 'line'>,
  places: readonly Place[] = [],
): CalledBy | undefined => {
  const inside = (place: Place) => place.file === file && place.line >= line && place.line <= endLine;
  const outside = places.filter((place) => !inside(place));
  if (outside.some((place) => test || !place.test)) return undefined;
  const own = outside.length < places.length;
  if (outside.length > 0) return own ? undefined : 'tests';
  return own ? 'own-class' : 'nothing';
};
