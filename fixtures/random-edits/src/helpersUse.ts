import { placed, started, undone } from './helpers.ts';

export const seen = [placed().buyer.id, undone().buyer.id, started.buyer.id];
