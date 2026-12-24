import { current, recent, reset } from './narrowed.ts';

reset();
export const seen = [current.buyer.id, recent().buyer.id];
