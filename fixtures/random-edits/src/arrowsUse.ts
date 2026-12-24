import { placed, started, undone } from './arrows.ts';

export const seen = [placed().buyer.id, undone().buyer.id, started().buyer.id];
