import { Library } from './methods.ts';

const library = new Library();
library.put('a');
library.put('b'); library.put('c');
const { find, count: total, ...rest } = library;
library['open']();
type Closing = Pick<Library, 'close'>;
export const kept = [find, total, rest, 'two words', `close`];
export type { Closing };
