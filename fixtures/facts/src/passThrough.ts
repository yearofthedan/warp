import { strings, total } from './lib/orders.ts';
import type { Order } from './lib/orders.ts';

export const front = (order: Order, orders: Order[]) => ({
  arrow: () => total(order),
  shorthand: { total },
  value: total,
  method(own: Order) {
    return total(own);
  },
  async awaited(own: Order) {
    await total(own);
  },
  work: () => total(order) + 1,
  chosen: () => total({ ...order, items: [] }),
  steps: () => {
    order.cancel();
    return total(order);
  },
  each: orders.map((own) => total(own)),
  now: total(order),
  bundled: () => strings.header.title.at(0),
});

export class Desk {
  constructor(private readonly order: Order) {}
  total = () => total(this.order);
  all = (...orders: [Order]) => total(...orders);
}
