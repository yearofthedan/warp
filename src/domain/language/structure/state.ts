import type { Naming } from '../names/scope.ts';
import type { ArchetypeData } from '../../config/data.ts';
import type { ParseRuleset } from '../names/ruleset.ts';

export interface State extends Naming {
  passed: ReadonlySet<string>;
  defs: Record<string, unknown>;
  archetypes: Record<string, ArchetypeData>;
  ruleset: ParseRuleset;
}
