import type { Declared, FileFacts, Join } from '../../../domain/facts/facts.ts';
import type { Model, ModuleView } from '../../../domain/model/resolve.ts';
import type { Finding, ProjectRule, Site } from '../../../domain/rules/rule.ts';
import { listed, usesOf } from '../../boundaries.ts';

const id = 'duplicated-join';

interface Repeated {
  join: Join;
  owners: [ModuleView, ModuleView];
  readers: Map<ModuleView, Site[]>;
}

interface Read {
  file: string;
  join: Join;
}

export const duplicatedJoin: ProjectRule = {
  id,
  scope: 'project',
  check: ({ model, project, atModule }) => {
    const found = new Map<string, Repeated>();
    for (const { file, join } of productionJoins(model, project.files)) {
      const reader = model.moduleOf(file)!;
      const owners = ownersOf(model, reader, ordered(join));
      if (!owners || ![reader, ...owners].every((module) => atModule(module).on)) continue;
      const key = keyOf(join);
      const repeated = found.get(key) ?? { join: ordered(join), owners, readers: new Map() };
      found.set(key, repeated);
      repeated.readers.set(reader, [...(repeated.readers.get(reader) ?? []), { file, line: join.line }]);
    }
    const depends = dependencies(model, project.files);
    return [...found.entries()]
      .filter(([, repeated]) => repeated.readers.size > 1)
      .map(([key, repeated]) => finding(key, repeated, offererOf(repeated.owners, depends)));
  },
};

const productionJoins = (model: Model, files: readonly FileFacts[]): Read[] => {
  const production = new Set(files.map((file) => file.path).filter((path) => !model.isTest(path)));
  return files
    .filter(({ path }) => production.has(path))
    .flatMap(({ path, joins }) =>
      joins
        .filter(({ left, right }) => production.has(left.file) && production.has(right.file))
        .map((join) => ({ file: path, join })),
    );
};

const ownersOf = (model: Model, reader: ModuleView, { left, right }: Join): Repeated['owners'] | undefined => {
  const owners = [model.moduleOf(left.file), model.moduleOf(right.file)];
  return owners.every((owner) => owner && owner !== reader) ? (owners as Repeated['owners']) : undefined;
};

const dependencies = (model: Model, files: readonly FileFacts[]): Set<string> =>
  new Set(
    files.flatMap(({ path, imports }) =>
      imports.map((edge) => `${model.moduleOf(path)?.id}->${model.moduleOf(edge.to)?.id}`),
    ),
  );

const offererOf = ([left, right]: Repeated['owners'], depends: Set<string>): ModuleView | undefined => {
  if (left === right) return left;
  if (depends.has(`${left.id}->${right.id}`)) return left;
  return depends.has(`${right.id}->${left.id}`) ? right : undefined;
};

const text = ({ name, member }: Declared): string => `${name.includes(' | ') ? `(${name})` : name}.${member}`;

const where = (field: Declared): string => `${field.file}#${text(field)}`;

const ordered = (join: Join): Join =>
  join.kind === 'compare' && where(join.right) < where(join.left)
    ? { ...join, left: join.right, right: join.left }
    : join;

const keyOf = (join: Join): string => {
  const { kind, left, right } = ordered(join);
  return `${kind}:${where(left)}=${where(right)}`;
};

const what = ({ kind, left, right }: Join): string =>
  kind === 'key' ? `look up ${text(left)} by ${text(right)}` : `match ${text(left)} against ${text(right)}`;

const dataOf = ([left, right]: Repeated['owners']): string =>
  left === right ? `${left.id}'s data` : `${left.id}'s and ${right.id}'s data`;

const offer = ([left, right]: Repeated['owners'], offerer: ModuleView | undefined): string => {
  const answer = 'as a function or a field that holds the answer, for each to call.';
  if (!offerer) return `A module that depends on both ${left.id} and ${right.id} should offer it, ${answer}`;
  if (left === right) return `${offerer.id} should offer it, ${answer}`;
  const other = offerer === left ? right : left;
  return `${offerer.id}, which already depends on ${other.id}, should offer it, ${answer}`;
};

const finding = (key: string, { join, owners, readers }: Repeated, offerer: ModuleView | undefined): Finding => {
  const modules = [...readers.keys()].map((reader) => reader.id).sort();
  const sites = [...readers.values()].map(([first]) => first!).toSorted((a, b) => a.file.localeCompare(b.file));
  return {
    rule: id,
    key: `${id}:${key}`,
    file: sites[0]!.file,
    line: sites[0]!.line,
    value: readers.size,
    limit: 1,
    message:
      `${readers.size} modules each ${what(join)}: ${listed(modules)}. They each do the same coordination of ` +
      `${dataOf(owners)} by hand, so each must change when it does, and the copies can drift apart. ` +
      offer(owners, offerer),
    sites,
    uses: usesOf(readers),
    parts: modules,
    details: {
      owners: [...new Set(owners.map((owner) => owner.id))],
      ...(offerer ? { offeredBy: offerer.id } : {}),
      kind: join.kind,
      left: join.left,
      right: join.right,
      modules: [...readers].map(([reader, found]) => ({ module: reader.id, sites: found })),
    },
  };
};
