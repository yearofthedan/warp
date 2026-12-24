import { draft, order, refund } from './orders.ts';

const made = Promise.resolve(draft());
export const placed = async () => order();
export const undone = async () => [refund()];
export const started = async () => made;
