import mutate from './stryker.files-outside-cache-key.mjs';

export default {
  // workaround: Stryker 10.1.1 looks for plugins inside its own package, where pnpm keeps none; remove when it resolves plugins from the project that installs it
  plugins: ['@stryker-mutator/vitest-runner'],
  testRunner: 'vitest',
  vitest: { configFile: 'stryker.vitest.config.ts' },
  mutate,
  incremental: true,
  incrementalFile: 'reports/stryker-incremental.json',
  // simplified: the rules came over with integration tests only, so break sits below the high mark; upgrade when break reaches 90, the high mark
  thresholds: { high: 90, low: 80, break: 89 },
  reporters: ['clear-text', 'html', 'json'],
  htmlReporter: { fileName: 'reports/mutation/mutation.html' },
  jsonReporter: { fileName: 'reports/mutation/mutation.json' },
};
