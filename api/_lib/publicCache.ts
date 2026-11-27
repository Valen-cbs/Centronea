import { invalidateByTag, waitUntil } from '@vercel/functions';

export const publicCacheTags = {
  catalog: 'public-catalog',
  config: 'public-config',
  sitemap: 'public-sitemap',
  vehicle: (id: string) => `public-auto-${id}`,
};

export async function revalidatePublicCache(...tags: string[]) {
  if (process.env.VERCEL !== '1') return;
  try {
    await invalidateByTag(tags);
  } catch (error) {
    console.warn('No se pudo revalidar la caché pública en el CDN', error);
  }
}

export function refreshPublicCache(...tags: string[]) {
  if (process.env.VERCEL === '1') waitUntil(revalidatePublicCache(...tags));
}

export function publishedVehicleTags(ids: readonly string[], { publicationChanged = false } = {}) {
  return [publicCacheTags.catalog, publicCacheTags.config, ...ids.map(publicCacheTags.vehicle),
    ...(publicationChanged ? [publicCacheTags.sitemap] : [])];
}
