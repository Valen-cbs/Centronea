import { CAR_OWNERS } from '../../../shared/carOwners.js';

export const OWNER_GROUPS = [...CAR_OWNERS, 'Sin asignar'].map((label, index) => ({
  label, color: ['#b88938', '#668ec3', '#9980b9', '#639c98', '#9299a5'][index],
}));

export const ownerPresentation = (value: unknown) => OWNER_GROUPS.find(group => group.label === value) || OWNER_GROUPS[4];
