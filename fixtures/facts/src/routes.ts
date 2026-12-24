import type { Depot, Site, Town } from './lib/depot.ts';

export const direct = (depot: Depot): void => depot.disk.rename('a');

export const kept = (depot: Depot): void => {
  const disk = depot.disk;
  disk.rename('b');
};

export const taken = (depot: Depot): void => {
  const { disk, orders: all } = depot;
  disk.rename('c');
  all[0]!.cancel();
};

export const given = ({ disk }: Depot): void => disk.rename('d');

export const nested = ({ depot: { disk } }: Site): void => disk.rename('e');

export const awaited = async (depot: Depot): Promise<void> => (await depot.open()).rename('f');

export const spare = (depot: Depot): void => depot.spare?.rename('g');

export const pulled = (depot: Depot): unknown => {
  const { rename } = depot.disk;
  return rename;
};

export const inherited = (town: Town): number => town.big.orders.length;

export const unnamed = (depot: Depot): number => depot.size.width;

export const single = (depot: Depot): unknown => depot.disk;

class Keeper {
  depot!: Depot;
}
export const own = (keeper: Keeper): unknown => keeper.depot.disk;

export const loop = (): void => {
  var first: any = second.disk;
  var second: any = first.disk;
};

export const either = (town: Town): void => town.either.rename('h');
