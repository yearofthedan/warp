import type { Export, FileFacts, Member, MemberGraph } from '../domain/facts/facts.ts';
import type { ProjectContext } from '../domain/rules/rule.ts';
import { offeredOutside, type Taken, takenBy } from './taken.ts';

export type UsedBy = 'nothing' | 'own-file' | 'tests';

export interface UnusedExport {
  path: string;
  name: Export;
  usedBy: UsedBy;
}

export const exportsUnusedOutside = ({
  model,
  verdicts,
  project: { files },
  atFile,
}: ProjectContext<object>): UnusedExport[] => {
  const byPath = new Map(files.map((file) => [file.path, file]));
  const production = files.filter(({ path }) => !model.isTest(path));
  const taken = takenBy(production, offeredOutside(model, verdicts), byPath);
  const tested = takenBy(
    files.filter(({ path }) => model.isTest(path)),
    [],
    byPath,
  );
  return files
    .filter(({ path }) => atFile(path).on)
    .flatMap((file) => {
      const { path } = file;
      const test = model.isTest(path);
      return file.exports.flatMap((name) => {
        const usedBy = usersOf(file, name, { taken, tested, test });
        return usedBy ? [{ path, name, usedBy }] : [];
      });
    });
};

interface Uses {
  taken: Taken;
  tested: Taken;
  test: boolean;
}

const usersOf = (file: FileFacts, name: Export, { taken, tested, test }: Uses): UsedBy | undefined => {
  const { declared } = name;
  if (declared.file !== file.path || taken(declared)) return undefined;
  const found = declarationsOf(file.members, name);
  if (found.length === 0 && declared.name !== 'default') return undefined;
  const usedInside = found.some((member) => usedInFile(file.members, member, found));
  if (tested(declared)) return test || usedInside ? undefined : 'tests';
  if (!usedInside) return 'nothing';
  return found.every(({ kind }) => kind === 'type') ? undefined : 'own-file';
};

const declarationsOf = ({ members }: MemberGraph, { line, declared }: Export): Member[] =>
  members.filter((member) => (declared.name === 'default' ? member.line === line : member.name === declared.name));

const usedInFile = ({ members, links }: MemberGraph, member: Member, own: readonly Member[]): boolean =>
  links.some(([from, to]) => members[to] === member && !own.includes(members[from]!));
