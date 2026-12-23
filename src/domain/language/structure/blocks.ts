export const blocks = {
  module: {
    called: 'a module',
    keys: [
      'description',
      'dir',
      'files',
      'entry',
      'archetype',
      'dependencies',
      'exposes',
      'public',
      'modules',
      'provides',
      'archetypes',
      'test',
      'ruleset',
    ],
  },
  archetype: {
    called: 'an archetype',
    keys: [
      'description',
      'marker',
      'requires',
      'entry',
      'exposes',
      'public',
      'provides',
      'archetypes',
      'modules',
      'test',
      'ruleset',
    ],
  },
  project: {
    called: 'the project',
    keys: ['description', 'provides', 'modules', 'test', 'ruleset'],
  },
  projectTest: {
    called: "the project's test block",
    keys: ['provides', 'modules', 'ruleset'],
  },
  test: {
    called: 'a test block',
    keys: ['requires', 'dependencies', 'provides', 'exposes', 'modules', 'ruleset'],
  },
  testModule: {
    called: 'a module',
    keys: [
      'description',
      'inherited',
      'dir',
      'files',
      'archetype',
      'of',
      'dependencies',
      'exposes',
      'modules',
      'ruleset',
    ],
  },
} satisfies Record<string, { called: string; keys: readonly string[] }>;

export type Block = keyof typeof blocks;
