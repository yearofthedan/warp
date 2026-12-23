import type { Grant } from '../domain/model/reach.ts';

export const grantText = ({ owner, ref }: Grant): string => (ref === undefined ? owner : `${owner} uses ${ref}`);
