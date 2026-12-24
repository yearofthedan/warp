import type { SourceFile } from 'typescript/ast';
import type { Scope } from './describe.ts';
import { type Part, partsOf } from './parts.ts';
import { signatureReader } from './signature.ts';

export interface Shape {
  text: string;
  global?: string;
}

const isScript = ({ externalModuleIndicator, commonJsModuleIndicator }: SourceFile): boolean =>
  !externalModuleIndicator && !commonJsModuleIndicator;

export const shapeOf = (scope: Scope): Shape => {
  const { sourceFile } = scope;
  if (sourceFile.fileName.endsWith('.json')) return { text: jsonShape(sourceFile.text) };
  if (sourceFile.isDeclarationFile) return { text: sourceFile.text, global: sourceFile.text };
  if (!/\.[cm]?tsx?$/.test(sourceFile.fileName))
    return { text: sourceFile.text, ...(isScript(sourceFile) ? { global: sourceFile.text } : {}) };
  const read = signatureReader(scope);
  const parts = sourceFile.statements.flatMap((statement) => partsOf(statement, read));
  if (isScript(sourceFile)) {
    const text = reachedText(parts, () => true);
    return { text, global: text };
  }
  const text = reachedText(parts, ({ visible }) => visible);
  return {
    text,
    ...(parts.some(({ global }) => global) ? { global: reachedText(parts, ({ global }) => global) } : {}),
  };
};

const jsonShape = (text: string): string => {
  try {
    return JSON.stringify(JSON.parse(text), (_, value: unknown) =>
      typeof value === 'object' && value !== null ? value : value === null ? null : typeof value,
    );
  } catch {
    return text;
  }
};

const reachedText = (parts: readonly Part[], isRoot: (part: Part) => boolean): string => {
  const mentioned = new Set<string>();
  const texts = new Map<Part, string>();
  const isReached = (part: Part) => isRoot(part) || part.names.some((name) => mentioned.has(name));
  let reached: Part[];
  do {
    reached = parts.filter((part) => !texts.has(part) && isReached(part));
    for (const part of reached) {
      const { text, names } = part.read();
      texts.set(part, text);
      for (const name of names) mentioned.add(name);
    }
  } while (reached.length > 0);
  return parts
    .flatMap(
      (part) =>
        texts.get(part) ??
        part
          .assigned()
          .filter((name) => mentioned.has(name))
          .map((name) => `${name} =`),
    )
    .join('\n');
};
