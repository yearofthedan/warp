import type { RefData } from '../../config/data.ts';
import type { Fail } from '../shared/shared.ts';

export interface PendingRef {
  ref: RefData;
  where: string;
  archetype: string;
  tests: boolean;
  surface?: true;
  opens?: string[];
}

export interface Group {
  name: string;
  at: string;
  refs: RefData[];
  test: boolean;
}

export interface Boundary {
  name: string;
  fence: boolean;
  testKey: 'dependencies' | 'test.dependencies';
  packages: readonly string[];
  testPackages: readonly string[];
}

export interface Scope {
  archetype: string;
  names: ReadonlySet<string>;
  groups: Map<string, Group>;
  parent?: Scope;
  inputs: ReadonlySet<string>;
  testInputs: ReadonlySet<string>;
  boundary: Boundary;
  kinds: ReadonlyMap<string, string>;
  own?: string;
  inherited: ReadonlySet<string>;
  passes?: true;
}

export interface GroupUse {
  kind: 'group';
  group: Group;
  refs: RefData[];
}

export type Resolved = RefData | GroupUse;

export interface Naming {
  pending: PendingRef[];
  fail: Fail;
}

export const projectName = 'project';

export const levelsOf = (scope: Scope): Scope[] => {
  const levels: Scope[] = [];
  for (let at: Scope | undefined = scope; at; at = at.parent) levels.push(at);
  return levels;
};

export const searchedFrom = (scope: Scope, top: boolean): Scope[] => {
  const levels = levelsOf(scope);
  return top ? [levels.at(-1)!] : levels;
};

export const refsOf = (resolved: Resolved): RefData[] => (resolved.kind === 'group' ? resolved.refs : [resolved]);
