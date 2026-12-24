export interface Project {
  files: FileFacts[];
}

export interface FileFacts {
  path: string;
  lines: number;
  imports: ImportEdge[];
  externals: ExternalImport[];
  unresolved: UnresolvedImport[];
  members: MemberGraph;
  functions: FunctionFacts[];
  classes: ClassFacts[];
  chains: Chain[];
  routes: Route[];
  joins: Join[];
  exports: Export[];
  mentions: Mention[];
}

export interface ImportEdge {
  from: string;
  to: string;
  via?: string;
  specifier: string;
  names: string[];
  typeOnly: boolean;
  reExport?: true;
  line: number;
}

export interface ExternalImport {
  from: string;
  package: string;
  specifier: string;
  names: string[];
  typeOnly: boolean;
  reExport?: true;
  line: number;
}

export interface UnresolvedImport {
  from: string;
  specifier: string;
  line: number;
}

export type MemberKind = 'function' | 'class' | 'state' | 'type' | 'code';

export interface Member {
  name: string;
  kind: MemberKind;
  line: number;
  endLine: number;
}

export interface MemberGraph {
  members: Member[];
  links: [number, number][];
}

export interface FunctionFacts {
  name: string;
  line: number;
  endLine: number;
  lines: number;
  statements: MemberGraph;
  complexity?: Complexity;
}

export interface Complexity {
  total: number;
  increments: { line: number; amount: number; reason: string }[];
}

export interface ClassFacts {
  name: string;
  line: number;
  endLine: number;
  lines: number;
  members: MemberGraph;
  methods: Method[];
}

export interface Method {
  name: string;
  line: number;
  declaredBy?: 'project' | 'library';
  overrides?: Declared;
  decorators?: Decorator[];
}

export type Decorator = Pick<Declared, 'file' | 'name'> | { specifier: string; name: string };

export interface Mention {
  name: string;
  line: number;
}

export interface Chain {
  line: number;
  root?: Declared;
  hops: Hop[];
  call: boolean;
  within?: number;
}

export interface Hop extends Declared {
  data?: true;
}

export interface Route {
  line: number;
  members: Declared[];
}

export interface Join {
  line: number;
  kind: 'compare' | 'key';
  left: Declared;
  right: Declared;
}

export interface Export {
  name: string;
  line: number;
  declared: Declared;
}

export interface Declared {
  file: string;
  name: string;
  member?: string;
}
