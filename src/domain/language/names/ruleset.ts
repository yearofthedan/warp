import type { RefData, RulesetData } from '../../config/data.ts';

export type Names = (entry: string, where: string) => RefData | undefined;

export type ParseRuleset = (value: unknown, at: string, names?: Names) => RulesetData | undefined;
