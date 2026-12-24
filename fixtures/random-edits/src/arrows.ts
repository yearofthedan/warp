import { draft, order, refund } from './orders.ts';

export const placed = () => order();
export const undone = () => refund();
export const started = () => draft();
