import type { Chain, FileFacts, ImportEdge } from '../../../domain/facts/facts.ts';

export interface User {
  line: number;
  names: Set<string>;
  passedOn: Set<string>;
}

type Users = Map<string, User>;

export const usersByFile = (files: readonly FileFacts[]): Map<string, Users> => {
  const objects = new Map(files.map((file) => [file.path, objectsIn(file)]));
  const found = new Map<string, Users>();
  for (const file of files)
    for (const edge of file.imports.filter((edge) => !edge.typeOnly && !edge.reExport)) {
      const users = found.get(edge.to) ?? new Map<string, User>();
      found.set(edge.to, users);
      const user = users.get(file.path) ?? { line: edge.line, names: new Set(), passedOn: new Set() };
      users.set(file.path, user);
      for (const name of namesUsed(file, edge, objects.get(edge.to))) {
        user.names.add(name);
        if (onlyPassedOn(file, edge.to, name)) user.passedOn.add(name);
      }
    }
  return found;
};

export const everyName = '*';

const objectsIn = ({ members }: FileFacts): ReadonlySet<string> =>
  new Set(members.members.filter(({ kind }) => kind === 'state').map(({ name }) => name));

const namesUsed = (file: FileFacts, { to, names }: ImportEdge, objects?: ReadonlySet<string>): string[] => {
  if (names.length === 0) return [everyName];
  return names.flatMap((name) => {
    if (name === '*') return namespaceNames(file, to);
    const called = objects?.has(name) ? calledOn(file, to, name) : [];
    return called.length > 0 ? called : [name];
  });
};

const onlyPassedOn = ({ chains }: FileFacts, to: string, name: string): boolean => {
  const uses = chains.filter(({ root, hops }) => root?.file === to && namesOf(root.name, hops).includes(name));
  return uses.length > 0 && uses.every((chain) => chain.passedOn);
};

const namesOf = (root: string, [first]: Chain['hops']): (string | undefined)[] =>
  root === '*' ? [first?.name] : [root, `${root}.${first?.member}`];

const namespaceNames = ({ chains }: FileFacts, to: string): string[] =>
  chains.flatMap(({ root, hops: [first] }) =>
    root?.file === to && root.name === '*' && first?.file === to ? [first.name] : [],
  );

const calledOn = ({ chains }: FileFacts, to: string, object: string): string[] =>
  chains.flatMap(({ root, hops: [first, ...rest], call }) =>
    call && rest.length === 0 && root?.file === to && root.name === object && first?.name === object && first.member
      ? [`${object}.${first.member}`]
      : [],
  );
