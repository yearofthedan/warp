import type { Scope } from '../names/scope.ts';
import type { Bound } from '../names/references.ts';
import type { Block } from './blocks.ts';
import type { Naming } from '../names/scope.ts';
import type { ArchetypeData } from '../../config/data.ts';
import type { ParseRuleset } from '../names/ruleset.ts';

export interface Fence {
  own: Bound;
  tests: Bound;
}

export interface Options {
  block: Block;
  kinds: ReadonlyMap<string, string>;
  parent?: Scope;
  test?: boolean;
  fence?: Fence;
}

export interface State extends Naming {
  passed: ReadonlySet<string>;
  defs: Record<string, unknown>;
  archetypes: Record<string, ArchetypeData>;
  ruleset: ParseRuleset;
  archetype(name: string, def: Record<string, unknown>, options: Options): void;
}
