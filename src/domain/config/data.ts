export interface GroupOrigin {
  at: string;
  index: number;
  key: string;
}

export interface ModuleRefData {
  kind: 'module';
  group?: GroupOrigin;
  exported?: string;
  module: string;
  surface?: string;
  up?: number;
  top?: true;
  each?: true;
  written?: RefData;
}

export interface RequiredRefData {
  kind: 'required';
  group?: GroupOrigin;
  exported?: string;
  name: string;
  surface?: string;
  up?: number;
  written?: RefData;
}

export interface PackageRefData {
  kind: 'package';
  group?: GroupOrigin;
  exported?: string;
  pattern: string;
}

export type RefData = ModuleRefData | RequiredRefData | PackageRefData;

export type RuleSettingsData = Record<string, boolean | Record<string, unknown>>;

export type RulesetData = readonly RuleSettingsData[];

export type ExposesData =
  | { kind: 'all' }
  | { kind: 'none' }
  | { kind: 'files'; patterns: string[]; entry?: true }
  | { kind: 'surfaces'; surfaces: Record<string, RefData[]> };

export interface FilesModuleData {
  kind: 'files';
  name: string;
  patterns: string[];
  using: RefData[];
  exposes?: Exclude<ExposesData, { kind: 'surfaces' }>;
  public?: true;
  ruleset?: RulesetData;
  description?: string;
}

export type OfData = { kind: 'self' } | { kind: 'module'; ref: RefData; path: string[] };

export interface DirModuleData {
  kind: 'dir';
  name: string;
  paths: string[];
  archetype: string;
  test?: true;
  of?: OfData[];
  using: RefData[];
  inputs?: Record<string, RefData>;
  testInputs?: Record<string, RefData>;
  groupInputs?: Record<string, RefData[]>;
  testGroupInputs?: Record<string, RefData[]>;
  ruleset?: RulesetData;
  testRuleset?: RulesetData;
  public?: true;
  description?: string;
}

export interface TestModuleData {
  kind: 'test';
  inherited?: true;
  adds?: true;
  name: string;
  patterns: string[];
  of?: OfData[];
  using: RefData[];
  exposes?: Exclude<ExposesData, { kind: 'surfaces' }>;
  ruleset?: RulesetData;
  description?: string;
}

export type ModuleData = FilesModuleData | DirModuleData | TestModuleData;

export interface GroupData {
  at: string;
  refs: RefData[];
  test?: true;
}

export const isTestData = (module: ModuleData): boolean =>
  module.kind === 'test' || (module.kind === 'dir' && module.test === true);

export interface IdentifyData {
  marker: string;
}

export interface ArchetypeData {
  name: string;
  inline?: true;
  parent?: string;
  fence?: true;
  test?: true;
  description?: string;
  identify?: IdentifyData;
  requires: string[];
  testRequires?: string[];
  modules: ModuleData[];
  exposes?: ExposesData;
  public?: true;
  testExposes?: Record<string, RefData[]>;
  groups?: GroupData[];
  ruleset?: RulesetData;
  testRuleset?: RulesetData;
}

export const usersOf = (archetypes: Record<string, ArchetypeData>, archetype: ArchetypeData): DirModuleData[] =>
  Object.values(archetypes).flatMap((holder) =>
    holder.modules.filter(
      (module): module is DirModuleData => module.kind === 'dir' && module.archetype === archetype.name,
    ),
  );

export interface ConfigData {
  file: string;
  root: string;
  archetypes: Record<string, ArchetypeData>;
  tsconfig: string[];
}
