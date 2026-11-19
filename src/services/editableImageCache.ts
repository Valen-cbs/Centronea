import { getAdminSession } from '../lib/adminAuth.js';

// Sólo fuentes de respaldo R2: acotar también bytes, no sólo cantidad de imágenes.
interface ImageEntry {
  value: string;
  until: number;
  promise: Promise<string> | null;
}

const entries = new Map<string, ImageEntry>();
const MAX_CHARS = 12 * 1024 * 1024;
const TTL_MS = 300_000;
let session: string | null = null;

export function clearEditableImageCache() { entries.clear(); }

export async function readEditableImageSource(src: string, load: () => Promise<string>): Promise<string> {
  const token = getAdminSession()?.token ?? null;
  if (session !== token) { entries.clear(); session = token; }
  if (!token) return load();
  const cached = entries.get(src);
  if (cached && (cached.promise || cached.until > Date.now())) return cached.promise || cached.value;
  const entry: ImageEntry = { value: '', until: 0, promise: null };
  const request = Promise.resolve().then(load).then(value => {
    if (getAdminSession()?.token !== token) throw new Error('La sesión administrativa cambió.');
    if (entries.get(src) !== entry) return value;
    if (typeof value !== 'string' || value.length > MAX_CHARS) { entries.delete(src); return value; }
    entry.value = value;
    entry.until = Date.now() + TTL_MS;
    let chars = [...entries.values()].reduce((sum, item) => sum + item.value.length, 0);
    for (const [key, item] of entries) {
      if (entries.size <= 3 && chars <= MAX_CHARS) break;
      if (key !== src && !item.promise) { entries.delete(key); chars -= item.value.length; }
    }
    return value;
  }).catch(error => { if (entries.get(src) === entry) entries.delete(src); throw error; })
    .finally(() => { entry.promise = null; });
  entry.promise = request;
  entries.set(src, entry);
  return request;
}

if (typeof window !== 'undefined') {
  window.addEventListener('centronea_admin_auth', clearEditableImageCache);
  window.addEventListener('storage', event => {
    if (event.key === 'centronea_admin_inventory_change') clearEditableImageCache();
  });
}
