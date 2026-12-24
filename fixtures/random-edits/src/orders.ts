type Address = { city: string; zip: { code: string } };

export interface Order {
  id: string;
  buyer: { id: string; address: Address };
}

export interface Refund {
  id: string;
  buyer: { id: string; address: Address };
}

export const buyer = { id: 'b', address: { city: 'Berlin', zip: { code: '10115' } } };
export const order = (): Order => ({ id: 'o', buyer });
export const refund = (): Refund => ({ id: 'r', buyer });
export const draft = () => ({ id: 'd', buyer });
