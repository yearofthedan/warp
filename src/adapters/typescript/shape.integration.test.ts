import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vite-plus/test';
import { typescriptAnalyzer } from './project.ts';

const lib = `export interface One { a: number }
export interface Two { a: number }
export const literal = () => ({ a: 1 });
export const one = (): One => ({ a: 1 });
export const two = (): Two => ({ a: 1 });
export const call = <T,>(run: () => T) => run();
export const pick = <T extends string>(run: () => T) => run();
`;
const importLib = "import { literal, one, two, call, pick, type One, type Two } from './lib.ts';\n";

type Shapes = ReturnType<ReturnType<ReturnType<typeof typescriptAnalyzer>['open']>['shapes']>;
type Edit = [before: string, after: string];

const seenOutside: Record<string, Edit> = {
  'an object literal given a type': ['export const x = { a: 1 };', 'export const x: { a: number } = { a: 1 };'],
  'an object literal moved to another file': ['export const x = literal();', 'export const x = { a: 1 };'],
  'a function returning another named type': ['export const f = () => one();', 'export const f = () => two();'],
  'a function returning another object literal': [
    'export const f = () => literal();',
    'export const f = () => ({ a: 1 });',
  ],
  'a helper that an exported function calls': [
    'const helper = () => one();\nexport const f = () => helper();',
    'const helper = () => two();\nexport const f = () => helper();',
  ],
  'a helper that sets an exported constant': [
    'const helper = () => one();\nexport const x = helper();',
    'const helper = () => two();\nexport const x = helper();',
  ],
  'a type that only a return type names': [
    'type Named = One;\nexport const f = (): Named => one();',
    'type Named = Two;\nexport const f = (): Named => two();',
  ],
  'a class inside a function': [
    'interface Local { a: number }\nexport const f = () => null! as Local;',
    'interface Local { a: number }\nexport const f = () => { class Local { a = 1 } return new Local(); };',
  ],
  'the test an inferred type guard makes': [
    "export const is = (z: One | string) => typeof z !== 'string';",
    'export const is = (z: One | string) => !!z;',
  ],
  'a field typed by its constructor': [
    'export class K { a; constructor() { this.a = one(); } }',
    'export class K { a; constructor() { this.a = two(); } }',
  ],
  'a private field': ['export class K { private p = one(); }', 'export class K { private p = two(); }'],
  'a private method': [
    'export class K { private p() { return one(); } }',
    'export class K { private p() { return two(); } }',
  ],
  'a getter': ['export class K { get g() { return one(); } }', 'export class K { get g() { return two(); } }'],
  'a method returning this': ['export class K { g() { return this; } }', 'export class K { g() { return new K(); } }'],
  'a property set on a function': ['export function f() {}\nf.a = one();', 'export function f() {}\nf.a = two();'],
  'an assignment that narrows a variable': [
    'let h: One | Two;\nh = one();\nexport const x = h;',
    'let h: One | Two;\nh = two();\nexport const x = h;',
  ],
  'an assignment in a function called in place': [
    'let h: One | Two = one();\n(() => { h = one(); })();\nexport const x = h;',
    'let h: One | Two = one();\n(() => { h = two(); })();\nexport const x = h;',
  ],
  'an assignment that ends a narrowing, in a function nothing outside reaches': [
    'let h: One | Two = one();\nconst reset = () => {};\nexport const x = { g: () => ({ r: h }) };',
    'let h: One | Two = one();\nconst reset = () => { h = two(); };\nexport const x = { g: () => ({ r: h }) };',
  ],
  'an assignment that ends a narrowing, in a function inside another': [
    'export const f = () => { let h: One | Two = one(); const reset = () => {}; return { reset, g: () => ({ r: h }) }; };',
    'export const f = () => { let h: One | Two = one(); const reset = () => { h = two(); }; return { reset, g: () => ({ r: h }) }; };',
  ],
  'a name imported from elsewhere': [
    "import { one as named } from './lib.ts';\nexport const x = named();",
    "import { two as named } from './lib.ts';\nexport const x = named();",
  ],
  'a name exported in a list': [
    'const first = one(), second = two();\nexport { first as x };',
    'const first = one(), second = two();\nexport { second as x };',
  ],
  'a default export': ['export default one();', 'export default two();'],
  'an async function': ['export const f = async () => one();', 'export const f = async () => two();'],
  'a tuple': ['export const f = () => [one()] as const;', 'export const f = () => [two()] as const;'],
  'a callback whose result sets a type': ['export const x = call(() => one());', 'export const x = call(() => two());'],
  'a callback whose literal result sets a type': [
    "export const x = pick(() => 'on');",
    "export const x = pick(() => 'off');",
  ],
  'a literal a function returns': ["export const f = () => 'on' as const;", "export const f = () => 'off' as const;"],
  'which type parameter a function returns': [
    'export const f = <T,>(a: T) => <T,>(b: T) => a;',
    'export const f = <T,>(a: T) => <T,>(b: T) => b;',
  ],
  'a member of an enum': [
    'enum E { A, B }\nexport const f = () => E.A as const;',
    'enum E { A, B }\nexport const f = () => E.B as const;',
  ],
  'a helper inside a namespace': [
    'export namespace N { const helper = () => one(); export const f = () => helper(); }',
    'export namespace N { const helper = () => two(); export const f = () => helper(); }',
  ],
};

const unseen: Record<string, Edit> = {
  'a body whose result keeps its type': [
    'export const f = () => one();',
    'export const f = () => { const made = one(); return made; };',
  ],
  'a body with a declared result': [
    'export function f(): One | Two { return one(); }',
    'export function f(): One | Two { return two(); }',
  ],
  'a constructor of typed fields': [
    'export class K { a: One; constructor() { this.a = one(); } }',
    'export class K { a: One; constructor() { this.a = { a: 2 }; } }',
  ],
  'a setter': ['export class K { set s(a: number) {} }', 'export class K { set s(a: number) { one(); } }'],
  'a callback that returns nothing': [
    'export const x = call(() => { one(); });',
    'export const x = call(() => { two(); });',
  ],
  'a boolean a callback returns': [
    'export const x = call(() => Math.random() > 1);',
    'export const x = call(() => Math.random() > 2);',
  ],
  'a declaration nothing outside reaches': [
    'export const f = () => one();',
    'const [inside, { a: other }] = [1, one()];\ninterface Inside {}\nexport const f = () => one();',
  ],
  'an import only a body uses': [
    'export const f = (): void => {};',
    "import * as all from './lib.ts';\nexport const f = (): void => { all.one(); };",
  ],
};

let root: string;
const shapes: Shapes[] = [];

const shapesIn = (texts: Record<string, string>): Shapes => {
  const files = new Map(Object.entries(texts).map(([file, text]) => [join(root, file), text]));
  const project = typescriptAnalyzer().open(root, ['tsconfig.json'], { files, removed: new Set(), folders: new Set() });
  try {
    return project.shapes(Object.keys(texts));
  } finally {
    project.dispose();
  }
};

const edits = Object.entries({ ...seenOutside, ...unseen });
const fileOf = (name: string) => `case${edits.findIndex(([edit]) => edit === name)}.ts`;

const shapesOf = (file: string, ...texts: string[]) => texts.map((text) => shapesIn({ [file]: text }).get(file)!);

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'warp-shape-'));
  const compilerOptions = {
    target: 'esnext',
    module: 'esnext',
    moduleResolution: 'bundler',
    allowImportingTsExtensions: true,
    noEmit: true,
    strict: true,
    allowJs: true,
  };
  writeFileSync(join(root, 'tsconfig.json'), JSON.stringify({ compilerOptions, include: ['*', '*.json'] }));
  writeFileSync(join(root, 'lib.ts'), lib);
  for (const version of [0, 1] as const)
    shapes.push(shapesIn(Object.fromEntries(edits.map(([name, edit]) => [fileOf(name), importLib + edit[version]]))));
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("a file's shape", () => {
  it.each(Object.keys(seenOutside))('changes with %s', (name) => {
    const [before, after] = shapes.map((shape) => shape.get(fileOf(name)));
    assert.ok(before && after);
    assert.notDeepEqual(before, after);
  });

  it.each(Object.keys(unseen))('stays the same after an edit to %s', (name) => {
    const [before, after] = shapes.map((shape) => shape.get(fileOf(name)));
    assert.ok(before);
    assert.deepEqual(before, after);
  });

  it('says what a file adds for every other file, apart from what it exports', () => {
    const augment = (type: string, exported: string) =>
      `import type { One, Two } from './lib.ts';\ndeclare global { var shared: ${type} }\nexport const x = ${exported};\n`;
    const [before, exportEdited, globalEdited] = shapesOf(
      'augment.ts',
      augment('One', '1'),
      augment('One', "''"),
      augment('Two', '1'),
    );
    assert.equal(exportEdited!.global, before!.global);
    assert.notEqual(exportEdited!.hash, before!.hash);
    assert.notEqual(globalEdited!.global, before!.global);
    assert.equal(shapesOf('module.ts', 'export const x = 1;')[0]!.global, undefined);
  });

  it('counts every declaration of a file that is not a module as global', () => {
    const [before, after] = shapesOf('script.ts', 'const x = 1;', "const x = '';");
    assert.ok(before!.global);
    assert.notEqual(before!.global, after!.global);
  });

  it('is the whole text of a JavaScript file, and the types in a JSON file', () => {
    const [js, jsEdited] = shapesOf('code.js', 'export const f = () => 1;', 'export const f = () => 2;');
    assert.notEqual(js!.hash, jsEdited!.hash);
    const [json, valueEdited, typeEdited] = shapesOf('data.json', '{"a":[1]}', '{"a":[2]}', '{"a":["b"]}');
    assert.deepEqual(json, valueEdited);
    assert.notEqual(json!.hash, typeEdited!.hash);
  });
});
