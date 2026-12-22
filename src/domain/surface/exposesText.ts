import type { ExposesData } from '../config/data.ts';

export const exposesText = (exposes: ExposesData): string => {
  if (exposes.kind === 'none') return 'nothing';
  if (exposes.kind === 'all') return 'all its files';
  if (exposes.kind === 'files') return `{ files: [${exposes.patterns.join(', ')}] }`;
  return Object.keys(exposes.surfaces).join(', ');
};
