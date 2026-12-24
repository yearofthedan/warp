import { sentence } from '../../advice.ts';
import { place } from '../../place.ts';
import type { Verdicts } from '../../../domain/model/reach.ts';
import type { Model, ModuleView } from '../../../domain/model/resolve.ts';
import type { ImportEdge } from '../../../domain/facts/facts.ts';
import { type Finding, noOptions, type ProjectRule } from '../../../domain/rules/rule.ts';

const id = 'duplicate-exposure';

const exposingBoth = (verdicts: Verdicts, module: ModuleView, from: string, to: string): ModuleView | undefined => {
  for (let at: ModuleView | undefined = module; at; at = at.parent)
    if (verdicts.surface(at).has(from) && verdicts.surface(at).has(to)) return at;
  return undefined;
};

export const duplicateExposure: ProjectRule = {
  id,
  scope: 'project',
  parseOptions: noOptions,
  check: ({ model, verdicts, project, atFile }) =>
    project.files.flatMap((file) => {
      const module = model.moduleOf(file.path);
      if (!module || !atFile(file.path).on) return [];
      const reExports = file.imports.filter((edge) => edge.reExport);
      const doubled = [...Map.groupBy(reExports, (edge) => edge.via ?? edge.to)].flatMap(([to, edges]) => {
        const surface = to === file.path ? undefined : exposingBoth(verdicts, module, file.path, to);
        return surface ? [{ to, surface, edges }] : [];
      });
      return doubled.length > 0 ? [finding(model, file.path, doubled)] : [];
    }),
};

interface Doubled {
  to: string;
  surface: ModuleView;
  edges: ImportEdge[];
}

const finding = (model: Model, from: string, doubled: readonly Doubled[]): Finding => {
  const files = doubled.map(({ to }) => to);
  const modules = [...new Set(doubled.map(({ surface }) => surface.id))];
  const edges = doubled.flatMap((each) => each.edges);
  const expose = modules.length === 1 ? 'exposes' : 'expose';
  const [what, them] =
    files.length === 1
      ? [`${files[0]}, which ${sentence(modules)} also ${expose}`, 'it']
      : [`${files.length} files that ${sentence(modules)} also ${expose} (${firstFew(files)})`, 'them'];
  return {
    rule: id,
    key: `${id}:${from}`,
    file: from,
    line: edges[0]!.line,
    value: files.length,
    message:
      `${from} (${place(model, from)}) re-exports ${what}, so importers have two ways to the same names. ` +
      `Pick one way in: stop re-exporting ${them}, or take ${them} off what ${sentence(modules)} ${expose}.`,
    details: { modules, files, edges },
  };
};

const firstFew = (files: readonly string[]): string => {
  const rest = files.length - 3;
  return sentence(rest > 1 ? [...files.slice(0, 3), `${rest} more`] : files);
};
