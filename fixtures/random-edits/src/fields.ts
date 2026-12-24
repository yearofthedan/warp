import { draft, order, refund } from './orders.ts';

export class Cart {
  placed;
  undone;
  constructor() {
    this.placed = order();
    this.undone = refund();
  }
}
