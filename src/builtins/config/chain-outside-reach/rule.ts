import type { Declared, FileFacts } from '../../../domain/facts/facts.ts';
import { fixesFor } from '../../../domain/fixes/fixes.ts';
import type { Verdicts } from '../../../domain/model/reach.ts';
import type { Model } from '../../../domain/model/resolve.ts';
import { type Finding, noOptions, type ProjectContext, type ProjectRule } from '../../../domain/rules/rule.ts';
import { fixSteps, sentence } from '../../advice.ts';
import { place } from '../../place.ts';

const id = 'chain-outside-reach';

export const chainOutsideReach: ProjectRule = {
  id,
  scope: 'project',
  parseOptions: noOptions,
  check: (context) =>
    context.project.files.flatMap((file) => {
      if (!context.atFile(file.path).on) return [];
      const crossings = crossingsOf(context.model, context.verdicts, file);
      const byWay = Map.groupBy(crossings, ({ through, to }) => `${through.file}#${text(through)}->${to.file}`);
      return [...byWay].map(([way, found]) => finding(context, file.path, way, found));
    }),
};

interface Crossing {
  line: number;
  through: Declared;
  to: Declared;
}

const crossingsOf = (model: Model, verdicts: Verdicts, { path, imports, routes }: FileFacts): Crossing[] => {
  const reader = model.moduleOf(path);
  const imported = new Set(imports.map((edge) => model.moduleOf(edge.to)));
  const inReach = ({ file }: Declared): boolean =>
    model.moduleOf(file) !== reader && verdicts.verdict(path, file)?.allowed === true;
  return routes.flatMap(({ line, members }) => {
    const crossings = members.flatMap((to, at): Crossing[] => {
      if (imported.has(model.moduleOf(to.file)) || !isUndeclared(verdicts, path, to)) return [];
      const through = members.slice(0, at).findLast(inReach);
      return through ? [{ line, through, to }] : [];
    });
    return crossings.slice(0, 1);
  });
};

const isUndeclared = (verdicts: Verdicts, from: string, { file }: Declared): boolean => {
  const verdict = verdicts.verdict(from, file);
  return verdict?.allowed === false && verdict.reason === 'not-in-dependencies';
};

const text = ({ name, member }: Declared): string => `${name}.${member}`;

const finding = (
  { config, model }: ProjectContext<object>,
  from: string,
  way: string,
  crossings: Crossing[],
): Finding => {
  const { line, through, to } = crossings[0]!;
  const source = model.moduleOf(from)!;
  const middle = model.moduleOf(through.file)!;
  const target = model.moduleOf(to.file)!;
  const used = [...new Set(crossings.map((crossing) => text(crossing.to)))];
  const fixes = fixesFor(config, model, from, to.file);
  const declare = fixes ? `, or ${sentence(fixSteps(model, fixes))}` : '';
  return {
    rule: id,
    key: `${id}:${from}->${way}`,
    file: from,
    line,
    value: used.length,
    message:
      `${from} (${place(model, from, source)}) uses, through ${text(through)}, ${sentence(used)} of ${to.file} (${place(model, to.file, target)}), ` +
      `which is outside ${source.name!}'s reach. ` +
      `Have ${middle.id} offer what ${source.name!} needs${declare}.`,
    details: {
      from: source.id,
      through,
      to: target.id,
      uses: crossings.map((crossing) => ({ line: crossing.line, ...crossing.to })),
    },
  };
};
