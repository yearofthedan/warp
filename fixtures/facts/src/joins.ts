import type { Catalog, Entry, Line } from './lib/catalog.ts';

export const matches = (entry: Entry, line: Line): boolean => entry.sku === line.sku;

export const entryOf = (catalog: Catalog, line: Line): Entry | undefined => catalog.entries[line.sku];

export const linesFor = (catalog: Catalog, entry: Entry): Line[] => catalog.lines.filter(({ sku }) => sku !== entry.sku);

export const ordered = (line: Line, qty: number): boolean => line.qty === qty;
