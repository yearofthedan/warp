import type { FileFacts } from '../domain/facts/facts.ts';
import { freshFacts } from './freshFacts.ts';
import type { CachedFile, FactsStore, OpenProject } from './ports.ts';

export const projectFacts = (open: () => OpenProject, store?: FactsStore): FileFacts[] => {
  const project = open();
  try {
    const { digest, hashes } = project;
    const fresh = freshFacts(store?.read(), { digest, hashes }, project.shapes);
    const asked = [...hashes.keys()].filter((file) => !fresh.has(file));
    const read = project.read(asked);
    const files = [...hashes].map(([file, hash]): [string, CachedFile] => [
      file,
      { ...(fresh.get(file) ?? read.get(file)), hash },
    ]);
    store?.write({ digest, files: Object.fromEntries(files) });
    return files.flatMap(([, { facts }]) => (facts ? [facts] : []));
  } finally {
    project.dispose();
  }
};
