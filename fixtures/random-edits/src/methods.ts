import { draft, order, refund } from './orders.ts';

export class Shop {
  private last = refund();
  place() {
    return order();
  }
  undo() {
    return this.last;
  }
  get draft() {
    return draft();
  }
  self() {
    return this;
  }
}
