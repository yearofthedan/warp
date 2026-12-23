import { strings, total } from './lib/orders.ts';
import type { Order } from './lib/orders.ts';

export const front = (order: Order, orders: Order[]) => {
  const now = total(order);
  const each = orders.map((own) => total(own));
  return {
    now,
    each,
    arrow: () => total(order),
    method(own: Order) {
      return total(own) + strings.header.title.length;
    },
  };
};

export class Desk {
  constructor(private readonly order: Order) {
    total(order);
  }
  total = () => total(this.order);
  get sum() {
    return total(this.order);
  }
}

export const top = [strings.header.title].map((title) => {
  const own = { items: [title], cancel() {} };
  return [1, 2].map(() => total(own));
});

export const outside = total({ items: [], cancel() {} });
