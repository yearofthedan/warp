import type { ConfigData } from '../domain/config/data.ts';
import { checkModel } from './checkModel.ts';
import { type ConfigLines, placeFindings } from './configLines.ts';
import { type Model, resolveModel } from '../domain/model/resolve.ts';
import { loosenings } from './loosening.ts';
import { diff } from '../domain/rules/diff.ts';
import type { Project } from '../domain/facts/facts.ts';
import { projectFacts } from './projectFacts.ts';
import type { Finding, Loosening, Rule } from '../domain/rules/rule.ts';
import type { Analyzer, FactsStore, FoldersAt, Overlay } from './ports.ts';

export interface ProjectCheck {
  config: unknown;
  requiredFile: string;
  check(root: string, overlay?: Overlay): Finding[];
  loosened(root: string, base: ConfigData, overlay?: Overlay): Finding[];
}

export interface Adapters {
  analyzer: Analyzer;
  foldersAt: FoldersAt;
  facts?: FactsStore;
}

export const modelProject = (
  { analyzer, foldersAt, facts }: Adapters,
  root: string,
  config: ConfigData,
  overlay?: Overlay,
): { model: Model; project: Project } => {
  const analyzed = projectFacts(
    () => analyzer.open(root, config.tsconfig, overlay),
    overlay ? keepingSaved(facts) : facts,
  );
  const project = { files: analyzed.filter((file) => file.path !== config.file) };
  const files = project.files.map((file) => file.path);
  return { model: resolveModel(config, foldersAt(root, overlay), files), project };
};

const keepingSaved = (facts?: FactsStore): FactsStore | undefined =>
  facts && {
    read: () => facts.read(),
    write: (entry) => {
      if (!facts.read()) facts.write(entry);
    },
  };

export const projectCheck = (
  adapters: Adapters,
  config: ConfigData,
  { rules = [], lines = new Map() }: { rules?: readonly Rule[]; lines?: ConfigLines } = {},
): ProjectCheck => ({
  config,
  requiredFile: config.tsconfig[0]!,
  check: (root, overlay) => {
    const { model, project } = modelProject(adapters, root, config, overlay);
    return placeFindings(lines, config.file, checkModel(config, model, project, rules));
  },
  loosened: (root, base, overlay) => {
    const { model, project } = modelProject(adapters, root, config, overlay);
    const files = project.files.map((file) => file.path);
    const baseModel = resolveModel(base, adapters.foldersAt(root, overlay), files);
    const { found, strict } = loosenings({ config, model }, { config: base, model: baseModel }, rules);
    const loose = rules.filter((rule) => found.some((entry) => entry.rule === rule.id));
    if (loose.length === 0) return [];
    const { added } = diff(
      checkModel(config, model, project, loose),
      checkModel(config, model, project, loose, strict),
    );
    return placeFindings(
      lines,
      config.file,
      added.map((finding) => ({ ...finding, loosened: behind(finding, found) })),
    );
  },
});

const behind = (finding: Finding, found: readonly Loosening[]): Loosening => {
  const ofRule = found.filter((entry) => entry.rule === finding.rule);
  return ofRule.find((entry) => entry.module === finding.module) ?? ofRule[0]!;
};
