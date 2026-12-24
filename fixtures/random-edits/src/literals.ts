import { draft, order, refund } from './orders.ts';

export const typed: { placed: { id: string } } = { placed: order() };
export const plain = { placed: { id: 'x' } };
export const both = () => plain;
export const noted: { note: { id: string } } = { note: { id: 'y' } };
