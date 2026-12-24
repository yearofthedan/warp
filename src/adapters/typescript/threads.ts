import { extname } from 'node:path';
import { MessageChannel, type MessagePort, receiveMessageOnPort, Worker } from 'node:worker_threads';
import type { Overlay, ReadFile } from '../../app/ports.ts';
import type { OpenFiles } from './openFiles.ts';

interface Opening {
  root: string;
  tsconfig: readonly string[];
  overlay: Overlay | undefined;
}

interface Task extends Opening {
  files: readonly string[];
}

export interface ThreadTask extends Task {
  port: MessagePort;
  done: Int32Array;
}

const graceMs = 10_000;

export const readOnThreads = (
  threads: number,
  opened: OpenFiles,
  opening: Opening,
  asked: readonly string[],
): Map<string, ReadFile> => {
  const count = Math.min(threads, asked.length);
  const [mine = [], ...others] = Array.from({ length: count }, (_, thread) =>
    asked.filter((_, index) => index % count === thread),
  );
  const started = others.map((files) => ({ files, reading: startReading({ ...opening, files }) }));
  const read = opened.read(mine);
  for (const { files, reading } of started)
    for (const [file, found] of reading.finish() ?? opened.read(files)) read.set(file, found);
  return read;
};

export const startReading = (task: Task): { finish(): Map<string, ReadFile> | undefined } => {
  const { port1: port, port2 } = new MessageChannel();
  const done = new Int32Array(new SharedArrayBuffer(4));
  const worker = new Worker(new URL(`./readThread${extname(import.meta.url)}`, import.meta.url), {
    workerData: { ...task, port: port2, done } satisfies ThreadTask,
    transferList: [port2],
  });
  worker.on('error', () => {});
  worker.unref();
  const started = performance.now();
  return {
    finish: () => {
      Atomics.wait(done, 0, 0, performance.now() - started + graceMs);
      const read = receiveMessageOnPort(port)?.message;
      port.close();
      void worker.terminate();
      return read;
    },
  };
};
