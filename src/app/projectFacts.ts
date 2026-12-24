import type { FileFacts } from '../domain/facts/facts.ts';
import { freshFacts } from './freshFacts.ts';
import type { CachedFile, FactsStore, OpenProject, Shape } from './ports.ts';

export const projectFacts = (open: () => OpenProject, store?: FactsStore): FileFacts[] => {
  const project = open();
  try {
    const { digest, hashes } = project;
    const fresh = freshFacts(store?.read(), { digest, hashes }, project.shapes);
    const asked = [...hashes.keys()].filter((file) => !fresh.has(file));
    const read = project.read(asked);
    const shapes = store ? project.shapes(asked) : new Map<string, Shape>();
    const files = [...hashes].map(([file, hash]): [string, CachedFile] => [
      file,
      { ...(fresh.get(file) ?? { ...read.get(file), ...shapeOf(shapes, file) }), hash },
    ]);
    store?.write({ digest, files: Object.fromEntries(files) });
    return files.flatMap(([, { facts }]) => (facts ? [facts] : []));
  } finally {
    project.dispose();
  }
};

const shapeOf = (shapes: ReadonlyMap<string, Shape>, file: string): Pick<CachedFile, 'shape'> => {
  const shape = shapes.get(file);
  return shape === undefined ? {} : { shape };
};
