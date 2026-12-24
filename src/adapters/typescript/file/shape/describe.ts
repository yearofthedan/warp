import type { Node, SourceFile } from 'typescript/ast';
import {
  type Checker,
  type LiteralType,
  ObjectFlags,
  type ObjectType,
  type Symbol,
  SymbolFlags,
  type Type,
} from 'typescript/sync';

export interface Described {
  text: string;
  names: readonly string[];
}

export interface Scope {
  sourceFile: SourceFile;
  checker: Checker;
  isOwn: (path: string) => boolean;
}

interface Place extends Scope {
  from: Node;
  literals: boolean;
}

export const describeType = (type: Type, place: Place): Described | undefined => {
  const alias = type.getAliasSymbol();
  if (alias) return generic(alias, type.getAliasTypeArguments(), place);
  if (type.isUnionType())
    return combined(type.getTypes(), ' | ', { ...place, literals: takesLiterals(type.getTypes(), place) });
  if (type.isIntersectionType()) return combined(type.getTypes(), ' & ', place);
  if (type.isLiteralType()) return place.literals ? literal(type, place) : undefined;
  if (type.isIntrinsicType()) return { text: place.checker.typeToString(type), names: [] };
  if (type.isTypeParameter()) return typeParameter(type, place);
  return type.isObjectType() ? declaredObject(type, place) : undefined;
};

const takesLiterals = (types: readonly Type[], { literals }: Place): boolean => {
  const booleans = types.filter((type) => type.isBooleanLiteralType()).length;
  return literals || (booleans === 2 && types.filter((type) => type.isLiteralType()).length === booleans);
};

const combined = (types: readonly Type[], by: string, place: Place): Described | undefined =>
  joined(
    types.map((type) => describeType(type, place)),
    (texts) => `(${texts.sort().join(by)})`,
  );

const generic = (symbol: Symbol, args: readonly Type[], place: Place): Described | undefined =>
  joined([declared(symbol, place), ...args.map((arg) => describeType(arg, place))], ([name, ...rest]) =>
    rest.length > 0 ? `${name}<${rest.join(', ')}>` : name!,
  );

const joined = (
  parts: readonly (Described | undefined)[],
  join: (texts: string[]) => string,
): Described | undefined => {
  const known = parts.flatMap((part) => part ?? []);
  if (known.length < parts.length) return undefined;
  return { text: join(known.map(({ text }) => text)), names: known.flatMap(({ names }) => names) };
};

const declared = (symbol: Symbol, place: Place): Described | undefined => {
  const [declaration] = symbol.declarations;
  if (!declaration || symbol.name.startsWith('__')) return undefined;
  const parent = symbol.getParent();
  if (parent && !isFile(parent)) {
    const holder = declared(parent, place);
    return holder && { ...holder, text: `${holder.text}.${symbol.name}` };
  }
  const isHere = declaration.path === place.sourceFile.path;
  const isReachable =
    parent || !place.isOwn(declaration.path) || (isHere && declaration.resolve()?.parent === place.sourceFile);
  return isReachable ? { text: `${declaration.path}#${symbol.name}`, names: isHere ? [symbol.name] : [] } : undefined;
};

const isFile = ({ flags, name }: Symbol): boolean => (flags & SymbolFlags.ValueModule) !== 0 && name.startsWith('"');

const literal = (type: LiteralType, place: Place): Described | undefined => {
  const symbol = type.getSymbol();
  if (symbol && symbol.flags & SymbolFlags.EnumMember) return declared(symbol, place);
  const text = type.isStringLiteralType() ? JSON.stringify(type.value) : place.checker.typeToString(type);
  return { text, names: [] };
};

const typeParameter = (type: Type, { sourceFile, checker, from }: Place): Described | undefined => {
  const declaration = type.getSymbol()?.declarations[0];
  const node = declaration?.path === sourceFile.path ? declaration.resolve() : undefined;
  let distance = 0;
  for (let at: Node | undefined = from; at; at = at.parent, distance++)
    if (at === node || at === node?.parent)
      return { text: `type ${checker.typeToString(type)} ${distance}`, names: [] };
  return undefined;
};

const declaredObject = (type: ObjectType, place: Place): Described | undefined => {
  const symbol = type.getSymbol();
  const isDeclared = (type.objectFlags & (ObjectFlags.ClassOrInterface | ObjectFlags.Reference)) !== 0;
  if (!symbol || !isDeclared || type.isTupleType()) return undefined;
  return generic(symbol, type.isTypeReference() ? place.checker.getTypeArguments(type) : [], place);
};
