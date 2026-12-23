import type { Order } from './orders.ts';

export interface Disk {
  rename(from: string): void;
}

export interface Shed {
  rename(from: string): void;
}

export class Depot {
  disk!: Disk;
  orders: Order[] = [];
  spare?: Disk;
  size = { width: 1 };
  open(): Promise<Disk> {
    return Promise.resolve(this.disk);
  }
}

export type Site = { depot: Depot };

export interface BigDepot extends Depot {
  floors: number;
}

export interface Town {
  big: BigDepot;
  either: Disk | Shed;
}
