import type { FileFacts } from '../../../domain/facts/facts.ts';
import { type Finding, type ProjectRule, wholeNumberOptions } from '../../../domain/rules/rule.ts';
import { listed } from '../../loops.ts';
import { everyName, type User, usersByFile } from './users.ts';

const id = 'over-familiar-file';
const defaults = { max: 2 };

export const overFamiliarFile: ProjectRule<typeof defaults> = {
  id,
  scope: 'project',
  defaults,
  parseOptions: wholeNumberOptions(defaults),
  check: ({ model, project: { files }, atFile }) => {
    const users = usersByFile(files);
    return files.flatMap((file): Finding[] => {
      const { on, options } = atFile(file.path);
      const all = [...(users.get(file.path) ?? [])];
      if (!on || model.isTest(file.path) || all.some(([, { names }]) => names.has(everyName))) return [];
      return all.flatMap(([path, user]) => {
        if (model.isTest(path)) return [];
        const names = [...user.names].filter((name) => usersOf(all, name) === 1).sort();
        return names.length > options.max && usesTogether(user, names)
          ? [finding(file, path, user, names, options.max)]
          : [];
      });
    });
  },
};

const usesTogether = ({ calls }: User, names: readonly string[]): boolean =>
  [...calls.values()].some((called) => names.filter((name) => called.has(name)).length > 1);

const usersOf = (all: readonly [string, User][], name: string): number =>
  all.filter(([, { names }]) => names.has(name)).length;

const folderOf = (path: string): string => path.slice(0, path.lastIndexOf('/') + 1);

const advice = (file: string, user: string): string =>
  folderOf(file) === folderOf(user)
    ? 'Join the two files, or move the code that calls these names in beside them and export the result.'
    : `Move them to ${user} or a file beside it, or move the code that calls them in beside them and export the result.`;

const finding = (file: FileFacts, path: string, user: User, names: string[], max: number): Finding => {
  const declared = new Set(names.map((name) => name.split('.')[0]!));
  const line = file.members.members.find(({ name }) => declared.has(name))?.line ?? 1;
  return {
    rule: id,
    key: `${id}:${path}->${file.path}`,
    file: file.path,
    line,
    value: names.length,
    limit: max,
    message:
      `${path} is the only file that uses ${names.length} names from ${file.path}: ${listed(names)}. ` +
      `Its limit here is ${max}. ${advice(file.path, path)}`,
    sites: [
      { file: file.path, line },
      { file: path, line: user.line },
    ],
    parts: names.map((name) => `${file.path}#${name}`),
    details: { user: path, names },
  };
};
