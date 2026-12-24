import { draft, order, refund } from './orders.ts';

let latest: ReturnType<typeof order> | ReturnType<typeof refund> = order();
const forget = () => {
  latest = refund();
};
export const current = latest;
export const reset = () => forget();
export const recent = () => latest;
