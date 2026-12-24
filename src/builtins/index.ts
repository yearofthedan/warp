import { registry } from '../domain/rules/registry.ts';
import type { Builtins, Renamed, Rule, RulesetDefinition } from '../domain/rules/rule.ts';
import { unrelatedMethods } from './code/unrelated-methods/rule.ts';
import { complexFunction } from './code/complex-function/rule.ts';
import { oversharedExport } from './code/overshared-export/rule.ts';
import { scatteredUse } from './code/scattered-use/rule.ts';
import { wideInterface } from './code/wide-interface/rule.ts';
import { importOutsideReach } from './config/import-outside-reach/rule.ts';
import { chainOutsideReach } from './config/chain-outside-reach/rule.ts';
import { unrelatedFileParts } from './code/unrelated-file-parts/rule.ts';
import { unrelatedStatements } from './code/unrelated-statements/rule.ts';
import { overFamiliarFile } from './code/over-familiar-file/rule.ts';
import { tooManyDependencies } from './code/too-many-dependencies/rule.ts';
import { oversizedModule } from './code/oversized-module/rule.ts';
import { moduleCycle } from './code/module-cycle/rule.ts';
import { wildcardPackage } from './config/wildcard-package/rule.ts';
import { requiresTooBroad } from './config/requires-too-broad/rule.ts';
import { packageOutsideReach } from './config/package-outside-reach/rule.ts';
import { crossModuleReexport } from './code/cross-module-reexport/rule.ts';
import { fileCycle } from './code/file-cycle/rule.ts';
import { duplicateExposure } from './code/duplicate-exposure/rule.ts';
import { unclaimedFile } from './code/unclaimed-file/rule.ts';
import { unresolvedImport } from './code/unresolved-import/rule.ts';
import { deadExport } from './code/dead-export/rule.ts';
import { deadMethod } from './code/dead-method/rule.ts';
import { overexposedExport } from './code/overexposed-export/rule.ts';
import { overexposedMethod } from './code/overexposed-method/rule.ts';
import { deadConfig } from './config/dead-config/rule.ts';
import { undeclaredPublicSurface } from './config/undeclared-public-surface/rule.ts';
import { unneededExposure } from './code/unneeded-exposure/rule.ts';
import { duplicatedJoin } from './code/duplicated-join/rule.ts';

const ruleClasses = {
  boundaries: [
    unclaimedFile,
    unresolvedImport,
    importOutsideReach,
    chainOutsideReach,
    packageOutsideReach,
    wildcardPackage,
    requiresTooBroad,
    crossModuleReexport,
    fileCycle,
    moduleCycle,
    deadConfig,
  ],
  cohesion: [complexFunction, unrelatedMethods, unrelatedFileParts, oversizedModule],
  coupling: [oversharedExport, scatteredUse, wideInterface, tooManyDependencies, overFamiliarFile, duplicatedJoin],
  opinionatedCohesion: [unrelatedStatements],
  exposure: [
    deadExport,
    deadMethod,
    overexposedExport,
    overexposedMethod,
    unneededExposure,
    duplicateExposure,
    undeclaredPublicSurface,
  ],
};

export const builtinRules: readonly Rule[] = Object.values(ruleClasses).flat();

const on = (rules: readonly Rule[]): RulesetDefinition => ({
  rules: Object.fromEntries(rules.map((rule) => [rule.id, 'on' as const])),
});

const readConfig: readonly Rule[] = [
  requiresTooBroad,
  deadConfig,
  importOutsideReach,
  chainOutsideReach,
  wildcardPackage,
  packageOutsideReach,
  undeclaredPublicSurface,
];

export const documented = (builtins: Builtins, version: string): Builtins => ({
  ...builtins,
  rules: builtins.rules.map((rule) => ({
    ...rule,
    docs: `https://github.com/yearofthedan/warp/blob/warp-v${version}/src/builtins/${readConfig.includes(rule) ? 'config' : 'code'}/${rule.id}/README.md`,
  })),
});

export const builtinRegistry = registry(builtinRules);

const renamed: Renamed = {
  'warp:dead-code': 'warp:exposure',
  'class-cohesion': unrelatedMethods.id,
  'file-cohesion': unrelatedFileParts.id,
  'function-cohesion': unrelatedStatements.id,
  'module-size': oversizedModule.id,
  'export-surface': wideInterface.id,
  'module-dependencies': tooManyDependencies.id,
  'export-consumers': oversharedExport.id,
  'cognitive-complexity': complexFunction.id,
  'unused-export': unneededExposure.id,
  'export-spread': scatteredUse.id,
  'repeated-derivation': duplicatedJoin.id,
  'surface-overlap': duplicateExposure.id,
  'package-glob': wildcardPackage.id,
  'blanket-requires': requiresTooBroad.id,
};

export const warp: Builtins = {
  renamed,
  rules: [...builtinRegistry.values()],
  rulesets: {
    boundaries: on(ruleClasses.boundaries),
    cohesion: on(ruleClasses.cohesion),
    'cohesion:opinionated': on(ruleClasses.opinionatedCohesion),
    coupling: on(ruleClasses.coupling),
    exposure: on(ruleClasses.exposure),
    toolkit: {
      rules: {
        'overshared-export': 'off',
        'wide-interface': 'off',
        'over-familiar-file': 'off',
        'duplicated-join': 'off',
        'unrelated-file-parts': 'off',
      },
    },
    wiring: { rules: { 'too-many-dependencies': 'off', 'scattered-use': 'off' } },
    test: { rules: { 'unrelated-statements': 'off', 'complex-function': 'off' } },
  },
};
