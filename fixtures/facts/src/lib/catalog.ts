export interface Item {
  kind: 'item';
  sku: string;
}

export interface Bundle {
  kind: 'bundle';
  sku: string;
}

export type Entry = Item | Bundle;

export interface Line {
  sku: string;
  qty: number;
}

export interface Catalog {
  entries: Record<string, Entry>;
  lines: Line[];
}
