import config from './stryker.config.mjs';

export default {
  ...config,
  vitest: { ...config.vitest, related: false },
  incremental: false,
  logLevel: 'warn',
  thresholds: { ...config.thresholds, break: null },
  reporters: ['clear-text', 'json'],
  clearTextReporter: { reportTests: false, logTests: false, skipFull: true },
  jsonReporter: { fileName: 'reports/mutation-changed.json' },
};
