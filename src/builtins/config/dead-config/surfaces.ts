import { type ExposesData, isTestData } from '../../../domain/config/data.ts';
import { exposesOf } from '../../../domain/surface/exposesOf.ts';
import { isTopLevel, type ModuleView } from '../../../domain/model/resolve.ts';
import type { Finding } from '../../../domain/rules/rule.ts';
import { childrenNamed, type Context, instancesOf, type Layer, named, unused, within } from './declarations.ts';

interface Declared {
  declaredIn: string;
  layer: Layer;
  exposes: string;
  holders: ModuleView[];
  files: (holder: ModuleView) => ReadonlySet<string>;
  remedy: string;
}

interface Written {
  declaredIn: string;
  layer: Layer;
  exposes: ExposesData;
  unwritten: ExposesData;
  holders: ModuleView[];
}

interface Edge {
  from: string;
  to: string;
}

export const unusedSurfaces = (context: Context): Finding[] => {
  const edges = context.project.files.flatMap((file) =>
    file.imports.map((edge) => ({ from: file.path, to: edge.via ?? edge.to })),
  );
  return declared(context)
    .filter((declaration) => isJudged(context, declaration))
    .filter(
      (declaration) =>
        !declaration.holders.some((holder) => reached(context, edges, holder, declaration.files(holder))),
    )
    .map(({ declaredIn, layer, exposes, holders, remedy }) => {
      const modules = holders.map((holder) => holder.id);
      const importers = layer === 'test' ? 'no test outside' : 'nothing outside';
      return unused(
        context.config,
        `${declaredIn}:${exposes}`,
        `${declaredIn} ${exposes}, but ${importers} ${holders.map(named).join(', ')} imports it. ${remedy}, or use the module where it is needed.`,
        { kind: 'surface', declaredIn, layer, exposes, modules },
      );
    });
};

export const redundantSurfaces = (context: Context): Finding[] =>
  written(context)
    .filter(
      ({ exposes, unwritten, holders }) =>
        exposes.kind === 'all' && unwritten.kind === 'all' && isJudged(context, { holders }),
    )
    .map(({ declaredIn, layer, holders }) =>
      unused(
        context.config,
        `${declaredIn}:exposes: all`,
        `${declaredIn} exposes: all, which is what a module does without exposes. Remove it, or list what other modules may import.`,
        { kind: 'default', declaredIn, layer, exposes: 'exposes: all', modules: holders.map((holder) => holder.id) },
      ),
    );

const isJudged = (context: Context, { holders }: Pick<Declared, 'holders'>): boolean =>
  holders.some((holder) => context.atModule(holder).on);

const reached = (context: Context, edges: readonly Edge[], holder: ModuleView, files: ReadonlySet<string>): boolean =>
  edges.some(({ from, to }) => files.has(to) && !within(context.model.moduleOf(from), holder));

const declared = (context: Context): Declared[] => [
  ...written(context).flatMap((surface) => surfaces(context, surface)),
  ...testSurfaces(context),
];

const instancesBelowRoot = (context: Context, archetype: string): ModuleView[] =>
  instancesOf(context, archetype).filter((instance) => instance !== context.model.root);

const written = (context: Context): Written[] =>
  Object.values(context.config.archetypes).flatMap((archetype) => {
    const instances = instancesBelowRoot(context, archetype.name);
    const judged = isEntry(archetype.exposes)
      ? instances.filter((instance) => !isTopLevel(context.model, instance))
      : instances;
    const own: Written[] = archetype.exposes
      ? [
          {
            declaredIn: archetype.name,
            layer: archetype.test ? 'test' : 'production',
            exposes: archetype.exposes,
            unwritten: exposesOf({ ...archetype, exposes: undefined }),
            holders: judged,
          },
        ]
      : [];
    const modules = archetype.modules.flatMap((module): Written[] =>
      module.kind !== 'dir' && module.exposes
        ? [
            {
              declaredIn: `${archetype.name}.${module.name}`,
              layer: isTestData(module) ? 'test' : 'production',
              exposes: module.exposes,
              unwritten: exposesOf({}),
              holders: childrenNamed(context, instancesOf(context, archetype.name), module.name),
            },
          ]
        : [],
    );
    return [...own, ...modules];
  });

const testSurfaces = (context: Context): Declared[] =>
  Object.values(context.config.archetypes).flatMap((archetype) =>
    Object.entries(archetype.testExposes ?? {}).map(([name, refs]) => ({
      declaredIn: archetype.name,
      layer: 'test' as const,
      exposes: `test.exposes ${name}`,
      holders: instancesBelowRoot(context, archetype.name),
      remedy: 'Remove it',
      files: (holder: ModuleView) => new Set(refs.flatMap((ref) => [...context.verdicts.files(holder, ref, 'test')])),
    })),
  );

const isEntry = (exposes: ExposesData | undefined): boolean => exposes?.kind === 'files' && exposes.entry === true;

const closing = 'Write exposes: [] in its place';

const surfaces = (context: Context, { declaredIn, layer, exposes, holders }: Written): Declared[] => {
  if (exposes.kind === 'all' || exposes.kind === 'none') return [];
  if (exposes.kind === 'files')
    return [
      {
        declaredIn,
        layer,
        exposes: whole(exposes),
        holders,
        remedy: closing,
        files: (holder) => context.verdicts.surface(holder),
      },
    ];
  const names = Object.keys(exposes.surfaces);
  return names.map((name) => ({
    declaredIn,
    layer,
    exposes: `exposes ${name}`,
    holders,
    remedy: names.length > 1 ? 'Remove it from the list' : closing,
    files: (holder) => context.verdicts.surface(holder, name),
  }));
};

const whole = ({ patterns, entry }: Extract<ExposesData, { kind: 'files' }>): string =>
  entry ? `entry: ${patterns.join(', ')}` : `exposes: { files: [${patterns.join(', ')}] }`;
