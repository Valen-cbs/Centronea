import type { CatalogVersion } from '../types/catalog.js';

// Las revisiones las emite PostgreSQL. Nunca se deducen del reloj del cliente.
export function compareCatalogVersions(left: unknown, right: unknown): number {
  if (left == null || right == null) return 0;
  const a = String(left);
  const b = String(right);
  if (/^\d+$/.test(a) && /^\d+$/.test(b)) {
    return BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0;
  }
  return a === b ? 0 : a.localeCompare(b);
}

export function isCatalogVersionBehind(actual: unknown, expected: unknown): boolean {
  return Boolean(expected != null && (actual == null || compareCatalogVersions(actual, expected) < 0));
}
export function latestCatalogVersion(...versions: (CatalogVersion | null | undefined)[]): CatalogVersion | null {
  let latest: CatalogVersion | null = null;
  for (const version of versions) {
    if (version != null && isCatalogVersionBehind(latest, version)) latest = version;
  }
  return latest;
}
