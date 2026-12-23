import type { Export, FileFacts, Member, MemberGraph } from '../../../domain/facts/facts.ts';
import type { Verdicts } from '../../../domain/model/reach.ts';
import { isPublic, type Model } from '../../../domain/model/resolve.ts';
import { type Finding, noOptions, type ProjectRule } from '../../../domain/rules/rule.ts';
import { type Taken, takenBy } from './taken.ts';

const id = 'dead-export';

type UsedBy = 'nothing' | 'own-file' | 'tests';

export const deadExport: ProjectRule = {
  id,
  scope: 'project',
  parseOptions: noOptions,
  check: ({ model, verdicts, project: { files }, atFile }) => {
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
        const test = model.isTest(file.path);
        return file.exports.flatMap((name) => {
          const usedBy = deadUse(file, name, { taken, tested, test });
          return usedBy ? [finding(file.path, name, usedBy)] : [];
        });
      });
  },
};

const offeredOutside = (model: Model, verdicts: Verdicts): string[] =>
  model.modules
    .filter((module) => isPublic(model, module, verdicts.exposes(module)))
    .flatMap((module) => [...verdicts.surface(module)]);

interface Uses {
  taken: Taken;
  tested: Taken;
  test: boolean;
}

const deadUse = (file: FileFacts, name: Export, { taken, tested, test }: Uses): UsedBy | undefined => {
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

const advice: Record<UsedBy, (path: string) => string> = {
  nothing: () => 'nothing uses it. Delete it.',
  'own-file': (path) => `only ${path} uses it. Stop exporting it.`,
  tests: () => 'only tests use it. Delete it with its tests, or move it to test code if it is a test helper.',
};

const finding = (path: string, { name, line }: Export, usedBy: UsedBy): Finding => ({
  rule: id,
  key: `${id}:${path}#${name}`,
  file: path,
  line,
  value: 1,
  message: `${path} exports ${name}, but ${advice[usedBy](path)}`,
  details: { name, usedBy },
});
