import { ConfigError } from '../../../domain/errors/configError.ts';
import type { ClassFacts, Declared, FileFacts, Method } from '../../../domain/facts/facts.ts';
import type { Finding, ProjectRule } from '../../../domain/rules/rule.ts';
import { offeredOutside, type Taken, takenBy } from '../../taken.ts';

const id = 'dead-method';
const defaults = { ignore: [] as string[] };

type CalledBy = 'nothing' | 'own-class' | 'tests';

export const deadMethod: ProjectRule<typeof defaults> = {
  id,
  scope: 'project',
  defaults,
  parseOptions: ({ ignore, ...rest }, at) => {
    const unknown = Object.keys(rest);
    if (unknown.length > 0) throw new ConfigError(`${at}: unknown key ${unknown.join(', ')}`);
    if (!Array.isArray(ignore) || ignore.some((name) => typeof name !== 'string'))
      throw new ConfigError(`${at}.ignore: expected a list of method names`);
    return { ignore: ignore as string[] };
  },
  check: ({ model, verdicts, project: { files }, atFile }) => {
    const offered = takenBy([], offeredOutside(model, verdicts), new Map(files.map((file) => [file.path, file])));
    const places = placesByName(files, model.isTest);
    const overridden = overriddenIn(files);
    return files.flatMap((file) => {
      const { on, options } = atFile(file.path);
      if (!on) return [];
      return file.classes
        .filter((cls) => !isOffered(file, cls, offered))
        .flatMap((cls) =>
          cls.methods
            .filter(({ name, declaredBy }) => declaredBy !== 'library' && !options.ignore.includes(name))
            .flatMap((method) => {
              const calledBy = deadCall(
                cls,
                { file: file.path, test: model.isTest(file.path) },
                places.get(method.name),
              );
              const isOverridden = overridden.has(memberKey({ file: file.path, name: cls.name, member: method.name }));
              return calledBy ? [finding(file.path, cls, method, calledBy, isOverridden)] : [];
            }),
        );
    });
  },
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

const deadCall = (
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

const advice: Record<CalledBy, (cls: string, isOverridden: boolean) => [why: string, fix: string]> = {
  nothing: () => ['nothing calls it', 'Call it where it is meant to be used, or delete it'],
  'own-class': (cls, isOverridden) =>
    isOverridden
      ? [`only ${cls} itself calls it, and a subclass overrides it`, 'Make it protected']
      : [`only ${cls} itself calls it`, 'Make it private'],
  tests: () => ['only tests call it', 'Delete it with its tests'],
};

const finding = (
  path: string,
  cls: ClassFacts,
  { name, line, declaredBy }: Method,
  calledBy: CalledBy,
  isOverridden: boolean,
): Finding => {
  const [why, fix] = advice[calledBy](cls.name, isOverridden);
  const type = `the type ${cls.name} extends or implements`;
  const elsewhere = declaredBy ? (calledBy === 'nothing' ? ` here and from ${type}` : `, and take it off ${type}`) : '';
  return {
    rule: id,
    key: `${id}:${path}:${cls.name}#${name}`,
    file: path,
    line,
    value: 1,
    message: `${cls.name}.${name} in ${path} is public, but ${why}. ${fix}${elsewhere}.`,
    details: { class: cls.name, name, calledBy },
  };
};
