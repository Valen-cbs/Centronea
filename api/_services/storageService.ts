import { HttpError } from '../_lib/httpError.ts';
import { S3Client, PutObjectCommand, DeleteObjectsCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { enqueueMediaCleanup } from '../_repositories/mediaCleanupRepository.ts';
import { getThumbnailKey } from '../../shared/photoVariants.ts';

let cachedR2Client: S3Client | null = null;

/**
 * Instancia y devuelve el cliente S3 para Cloudflare R2 (Singleton / Connection Pooling).
 * Reutiliza sockets TCP y sesiones TLS abiertas a Cloudflare R2 entre peticiones.
 */
function getR2Client() {
  if (cachedR2Client) {
    return cachedR2Client;
  }

  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.R2_BUCKET_NAME;

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    throw new Error('Configuración de Cloudflare R2 incompleta en el servidor.');
  }

  cachedR2Client = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  return cachedR2Client;
}

export function resetR2ClientForTests() {
  cachedR2Client = null;
}

// Lectura administrativa para editar sin depender del CORS del dominio público.
// La URL sólo identifica una clave del bucket configurado; nunca se hace fetch arbitrario.
export async function readImageForEditing(value: string): Promise<string> {
  const publicBase = process.env.R2_PUBLIC_URL;
  if (!publicBase) throw new HttpError(503, 'Almacenamiento no configurado.');
  const base = new URL(`${publicBase.replace(/\/$/, '')}/`);
  const url = new URL(value);
  const key = url.pathname.slice(base.pathname.length);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || url.search || url.hash ||
      !key.startsWith('autos/') || key.includes('..') || key.includes('%')) {
    throw new HttpError(400, 'La imagen no pertenece al almacenamiento de Centronea.');
  }
  const result = await getR2Client().send(new GetObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: key }));
  if (!/^image\/(jpeg|png|webp)$/.test(result.ContentType || '') || (result.ContentLength ?? 0) > 8 * 1024 * 1024) {
    throw new HttpError(400, 'Formato de imagen inválido.');
  }
  if (!result.Body) throw new Error('El almacenamiento no devolvió la imagen.');
  const bytes = await result.Body.transformToByteArray();
  return `data:${result.ContentType};base64,${Buffer.from(bytes).toString('base64')}`;
}

/**
 * Sube una imagen al bucket R2.
 */
export async function uploadImage(buffer: Buffer, mimeType: string, key: string): Promise<string> {
  const r2 = getR2Client();
  const bucketName = process.env.R2_BUCKET_NAME;
  const publicBase = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');

  if (!bucketName || !publicBase) throw new HttpError(503, 'Almacenamiento no configurado.');

  await r2.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
      CacheControl: 'public, max-age=31536000, immutable',
    })
  );

  return `${publicBase}/${key}`;
}

interface ImageUpload {
  buffer: Buffer;
  mimeType: string;
}

/** Publica la URL original al completar ambas subidas. */
export async function uploadImagePair(image: ImageUpload, thumbnail: ImageUpload, key: string) {
  const thumbnailKey = getThumbnailKey(key);
  if (!thumbnailKey) throw new HttpError(400, 'Ruta de imagen inválida.');
  const results = await Promise.allSettled([
    uploadImage(image.buffer, image.mimeType, key),
    uploadImage(thumbnail.buffer, thumbnail.mimeType, thumbnailKey),
  ]);
  const failure = results.find(result => result.status === 'rejected');
  if (failure?.status === 'rejected') {
    const publicBase = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');
    if (publicBase) {
      // A failed PUT can have reached R2 before its response was interrupted.
      // The UUID is new, so compensating both keys cannot affect existing photos.
      try { await deleteImagesFromR2([`${publicBase}/${key}`]); }
      catch (error) {
        try {
          await enqueueMediaCleanup([`${publicBase}/${key}`], error instanceof Error ? error.message : String(error));
        } catch (queueError) {
          // Conservar ambos diagnósticos sin sustituir el fallo original de subida.
          console.error('[upload] No se pudo encolar la limpieza de la imagen incompleta:', {
            urls: [`${publicBase}/${key}`],
            cleanupError: error instanceof Error ? error.message : String(error),
            queueError: queueError instanceof Error ? queueError.message : String(queueError),
          });
        }
      }
    }
    throw failure.reason;
  }
  return results[0].status === 'fulfilled' ? results[0].value : undefined;
}

/**
 * Elimina imágenes propias por URL pública y omite referencias externas.
 * @param {string[]} imageUrls - URLs públicas de imágenes.
 */
export async function deleteImagesFromR2(imageUrls: string[] = []) {
  if (!Array.isArray(imageUrls) || !imageUrls.length) return;

  const publicBase = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');
  if (!publicBase) throw new HttpError(503, 'Almacenamiento no configurado.');
  const base = new URL(`${publicBase}/`);
  let skippedExternal = 0;
  const keys = [...new Set(imageUrls.map(value => {
    const url = new URL(value);
    if (url.origin !== base.origin) { skippedExternal++; return []; }
    if (!url.pathname.startsWith(base.pathname) || url.search || url.hash) {
      throw new HttpError(400, 'La imagen no pertenece al almacenamiento de Centronea.');
    }
    const key = url.pathname.slice(base.pathname.length);
    if (!key.startsWith('autos/') || key.includes('..') || key.includes('%')) {
      throw new HttpError(400, 'Ruta de imagen inválida.');
    }
    const thumbnail = getThumbnailKey(key);
    return thumbnail ? [key, thumbnail] : [key];
  }).flat())];
  if (skippedExternal) console.info('[media cleanup] Referencias externas omitidas:', skippedExternal);
  if (!keys.length) return;
  const r2 = getR2Client();
  const bucketName = process.env.R2_BUCKET_NAME;
  if (!bucketName) throw new HttpError(503, 'Almacenamiento no configurado.');
  const result = await r2.send(new DeleteObjectsCommand({
    Bucket: bucketName,
    Delete: { Objects: keys.map(Key => ({ Key })), Quiet: true },
  }));
  if (result.Errors?.length) throw new Error('No se pudieron eliminar todas las imágenes.');
}
