import { either, isOrder, maybe } from './unions.ts';

const found = either(1) as ReturnType<typeof either> | string;
export const seen = [either(1).buyer.id, maybe(2)?.buyer.id, isOrder(found) ? found.buyer.id : found];
