import type { Folders } from '../domain/model/resolve.ts';
import type { FileFacts } from '../domain/facts/facts.ts';
import type { Finding } from '../domain/rules/rule.ts';

export interface Analyzer {
  open(root: string, tsconfig: readonly string[], overlay?: Overlay): OpenProject;
}

export interface Overlay {
  files: ReadonlyMap<string, string>;
  removed: ReadonlySet<string>;
  folders: ReadonlySet<string>;
}

export interface OpenProject extends CurrentFiles {
  read(files: readonly string[]): Map<string, ReadFile>;
  shapes: ShapesOf;
  dispose(): void;
}

export type ShapesOf = (files: readonly string[]) => ReadonlyMap<string, Shape>;

export interface Shape {
  hash: string;
  global?: string;
}

export interface CurrentFiles {
  digest: string;
  hashes: ReadonlyMap<string, string>;
}

export interface ReadFile {
  specifiers: string[];
  syntaxOf: string[];
  declaredIn: string[];
  shape?: Shape;
  facts: FileFacts;
}

export type FoldersAt = (root: string, overlay?: Overlay) => Folders;

export interface Repository {
  projectPath(): string;
  commit(ref: string): string;
  mergeBase(a: string, b: string): string;
  changedLines(base: string, head?: string): ChangedLines[];
  fileAt(commit: string, path: string): string | undefined;
  overlay(commit: string, requiredFile: string): Overlay | undefined;
}

export interface ChangedLines {
  file: string;
  from: number;
  to: number;
}

export interface Cache<T> {
  get(key: string): T | undefined;
  set(key: string, value: T): void;
  prune(keep: (key: string) => boolean): void;
}

export type FindingsCache = Cache<Finding[]>;

export interface FactsStore {
  read(): CachedFacts | undefined;
  write(facts: CachedFacts): void;
}

export interface CachedFacts {
  digest: string;
  files: Record<string, CachedFile>;
}

export interface CachedFile extends Partial<ReadFile> {
  hash: string;
}

export interface AskedVersion {
  file: string;
  version: string;
}

export interface ConfigSource {
  file: string;
  read(): Promise<ConfigText>;
}

export interface ConfigText {
  raw: unknown;
  plugins: Record<string, unknown>;
  lines: ReadonlyMap<string, number>;
  digest: string;
}
