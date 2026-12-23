import { registry } from '../domain/rules/registry.ts';
import type { Plugin, Rule, RulesetDefinition } from '../domain/rules/rule.ts';
import { classCohesion } from './code/class-cohesion/rule.ts';
import { cognitiveComplexity } from './code/cognitive-complexity/rule.ts';
import { exportConsumers } from './code/export-consumers/rule.ts';
import { exportSpread } from './code/export-spread/rule.ts';
import { exportSurface } from './code/export-surface/rule.ts';
import { importOutsideReach } from './config/import-outside-reach/rule.ts';
import { fileCohesion } from './code/file-cohesion/rule.ts';
import { functionCohesion } from './code/function-cohesion/rule.ts';
import { overFamiliarFile } from './code/over-familiar-file/rule.ts';
import { moduleDependencies } from './code/module-dependencies/rule.ts';
import { moduleSize } from './code/module-size/rule.ts';
import { moduleCycle } from './code/module-cycle/rule.ts';
import { packageGlob } from './config/package-glob/rule.ts';
import { blanketRequires } from './config/blanket-requires/rule.ts';
import { packageOutsideReach } from './config/package-outside-reach/rule.ts';
import { crossModuleReexport } from './code/cross-module-reexport/rule.ts';
import { fileCycle } from './code/file-cycle/rule.ts';
import { surfaceOverlap } from './code/surface-overlap/rule.ts';
import { unclaimedFile } from './code/unclaimed-file/rule.ts';
import { unresolvedImport } from './code/unresolved-import/rule.ts';
import { deadExport } from './code/dead-export/rule.ts';
import { deadMethod } from './code/dead-method/rule.ts';
import { deadConfig } from './config/dead-config/rule.ts';
import { unusedExport } from './code/unused-export/rule.ts';
import { repeatedDerivation } from './code/repeated-derivation/rule.ts';

const ruleClasses = {
  boundaries: [
    unclaimedFile,
    unresolvedImport,
    importOutsideReach,
    packageOutsideReach,
    packageGlob,
    blanketRequires,
    surfaceOverlap,
    crossModuleReexport,
    fileCycle,
    moduleCycle,
    deadConfig,
    unusedExport,
  ],
  cohesion: [functionCohesion, cognitiveComplexity, classCohesion, fileCohesion, moduleSize],
  coupling: [exportConsumers, exportSpread, exportSurface, moduleDependencies, overFamiliarFile, repeatedDerivation],
  deadCode: [deadExport, deadMethod],
};

export const builtinRules: readonly Rule[] = Object.values(ruleClasses).flat();

const on = (rules: readonly Rule[]): RulesetDefinition => ({
  rules: Object.fromEntries(rules.map((rule) => [rule.id, 'on' as const])),
});

const source = 'https://github.com/yearofthedan/warp/blob/main';

const readConfig: readonly Rule[] = [blanketRequires, deadConfig, importOutsideReach, packageGlob, packageOutsideReach];

const documented = (rule: Rule): Rule => ({
  ...rule,
  docs: `${source}/src/builtins/${readConfig.includes(rule) ? 'config' : 'code'}/${rule.id}/README.md`,
});

export const builtinRegistry = registry(builtinRules.map(documented));

export const warp: Plugin = {
  rules: [...builtinRegistry.values()],
  rulesets: {
    boundaries: on(ruleClasses.boundaries),
    cohesion: on(ruleClasses.cohesion),
    coupling: on(ruleClasses.coupling),
    'dead-code': on(ruleClasses.deadCode),
    toolkit: {
      rules: {
        'export-consumers': 'off',
        'export-surface': 'off',
        'over-familiar-file': 'off',
        'file-cohesion': 'off',
      },
    },
    wiring: { rules: { 'module-dependencies': 'off', 'export-spread': 'off' } },
    test: { rules: { 'function-cohesion': 'off', 'cognitive-complexity': 'off' } },
  },
};
