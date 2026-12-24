import { Cart } from './fields.ts';

const { placed, undone } = new Cart();
export const seen = [placed.buyer.id, undone.buyer.id, new Cart().placed.buyer.address];
