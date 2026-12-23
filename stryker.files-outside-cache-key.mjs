export default [
  'src/domain/**/*.ts',
  'src/builtins/**/*.ts',
  'src/adapters/reporters/**/*.ts',
  'src/app/{checkModel,diff,failures,freshFacts,load,loosening,projectFacts,versionProblem}.ts',
  'src/adapters/git/factsStore.ts',
  'src/adapters/package/askedVersion.ts',
  '!src/**/*.test.ts',
];
