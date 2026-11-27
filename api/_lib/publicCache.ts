import { invalidateByTag, waitUntil } from '@vercel/functions';

export function refreshPublicCache(...tags: string[]) {
  if (process.env.VERCEL !== '1') return;
  waitUntil(invalidateByTag(tags).catch((error: unknown) => {
    console.warn('No se pudo revalidar la caché pública en el CDN', error);
  }));
}
