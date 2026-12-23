import type { ConfigData, ModuleData } from '../../../domain/config/data.ts';
import { isWrittenAs, type ModuleView } from '../../../domain/model/resolve.ts';
import type { Finding, ProjectContext } from '../../../domain/rules/rule.ts';

export const id = 'dead-config';

export type Layer = 'production' | 'test';

export type UnusedDeclaration =
  | { kind: 'grant'; declaredIn: string; layer: Layer; using: string; modules: string[] }
  | { kind: 'surface'; declaredIn: string; layer: Layer; exposes: string; modules: string[] }
  | { kind: 'default'; declaredIn: string; layer: Layer; exposes: string; modules: string[] }
  | { kind: 'unimported'; declaredIn: string; layer: Layer; modules: string[] }
  | { kind: 'empty'; declaredIn: string; layer: Layer; selector: string };

export type Context = Pick<ProjectContext<object>, 'config' | 'model' | 'verdicts' | 'project' | 'atModule'> & {
  held: ReadonlySet<ModuleView>;
};

export const holding = ({ model, project }: Omit<Context, 'held'>): ReadonlySet<ModuleView> => {
  const held = new Set<ModuleView>();
  for (const file of project.files) for (let at = model.moduleOf(file.path); at; at = at.parent) held.add(at);
  return held;
};

export const instancesOf = ({ model, held }: Context, archetype: string): ModuleView[] =>
  model.modules.filter((module) => module.archetype === archetype && held.has(module));

export const holdersOf = ({ config, model, held }: Context, line: ModuleData): ModuleView[] =>
  model.modules
    .flatMap((module) => module.children)
    .filter((module) => held.has(module) && isWrittenAs(config, module, line));

export const named = (module: ModuleView): string => (module.parent === undefined ? 'the root' : module.id);

export const within = (module: ModuleView | undefined, holder: ModuleView): boolean => {
  for (let at = module; at; at = at.parent) if (at === holder) return true;
  return false;
};

export const unused = (config: ConfigData, key: string, message: string, details: UnusedDeclaration): Finding => ({
  rule: id,
  key: `${id}:${details.kind}:${key}`,
  file: config.file,
  line: 1,
  value: 1,
  message,
  details,
});
