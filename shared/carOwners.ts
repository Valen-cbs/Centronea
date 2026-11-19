export const CAR_OWNERS = ['Miguel', 'Caruso', 'Ambos', 'Otra entidad'] as const;
export type CarOwner = typeof CAR_OWNERS[number];

export function isCarOwner(value: unknown): value is CarOwner {
  return CAR_OWNERS.some(owner => owner === value);
}
