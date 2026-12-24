import { draft, order, refund } from './orders.ts';

export abstract class Flow {
  run() {
    this.first();
    this.second();
  }
  first() {
    return order();
  }
  second() {
    return refund();
  }
  third() {
    this.first();
  }
}
