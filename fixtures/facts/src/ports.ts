import type { Entry } from './lib/catalog.ts';
import type { Port } from './lib/ports.ts';
import type { Square } from './lib/shapes.ts';

export const use = (port: Port, entry: Entry, square: Square) => {
  port.write?.(port.read());
  return [port.size, entry.sku, square.side];
};
