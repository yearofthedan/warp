import { workerData } from 'node:worker_threads';
import { openFiles } from './openFiles.ts';
import type { ThreadTask } from './threads.ts';

const { root, tsconfig, overlay, files, port, done }: ThreadTask = workerData;

try {
  const opened = openFiles(root, tsconfig, overlay);
  try {
    port.postMessage(opened.read(files));
  } finally {
    opened.dispose();
  }
} finally {
  Atomics.store(done, 0, 1);
  Atomics.notify(done, 0);
}
