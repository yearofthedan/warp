import type { ExposesData, RefData } from '../config/data.ts';

interface Exposing {
  exposes?: ExposesData | undefined;
  test?: true;
  testExposes?: Record<string, RefData[]>;
}

export const exposesOf = ({ exposes, test, testExposes }: Exposing): ExposesData =>
  exposes ?? { kind: test && testExposes ? 'none' : 'all' };
