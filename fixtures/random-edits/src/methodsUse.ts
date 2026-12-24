import { Shop } from './methods.ts';

const shop = new Shop();
export const seen = [shop.self().place().buyer.id, shop.undo().buyer.id, shop.draft.buyer.id, shop['last'].buyer.id];
