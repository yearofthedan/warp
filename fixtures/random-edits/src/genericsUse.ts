import { placed, started, undone } from './generics.ts';

export const seen = async () => [(await placed()).buyer.id, (await undone())[0]!.buyer.id, (await started()).buyer.id];
