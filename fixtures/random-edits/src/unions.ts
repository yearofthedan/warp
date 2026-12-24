import { draft, order, refund } from './orders.ts';

const isEven = (count: number) => count % 2 === 0;
export const either = (count: number) => (isEven(count) ? order() : refund());
export const maybe = (count: number) => (isEven(count) ? order() : undefined);
export const isOrder = (value: ReturnType<typeof either> | string) => typeof value !== 'string';
