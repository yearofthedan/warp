import { draft, order, refund } from './orders.ts';

const place = () => order();
const undo = () => refund();
const start = () => draft();
export const placed = () => place();
export const undone = () => undo();
export const started = start();
