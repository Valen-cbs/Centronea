import { HttpError } from '../_lib/httpError.ts';
import { S3Client, PutObjectCommand, DeleteObjectsCommand, GetObjectCommand, HeadObjectCommand, CopyObjectCommand } from '@aws-sdk/client-s3';
import { enqueueMediaCleanup } from '../_repositories/mediaCleanupRepository.ts';
import { getThumbnailKey } from '../../shared/photoVariants.ts';
import { MAX_EDITABLE_IMAGE_BYTES } from '../../shared/photoUploadTransport.ts';
import { resolveR2Photo } from '../_lib/r2PhotoUrls.ts';
import { ADMIN_OPERATION_CLOCK_SKEW_MS, ADMIN_OPERATION_LIFETIME_MS } from '../../shared/adminOperationLifetime.ts';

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

/** Copia un par inmutable y verifica ambas variantes antes de publicar su destino. */
export async function copyStoredPhotoPair(source: string, target: string, abortSignal: AbortSignal) {
  const bucket = process.env.R2_BUCKET_NAME;
  const sourceThumbnail = getThumbnailKey(source);
  const targetThumbnail = getThumbnailKey(target);
  if (!bucket || !sourceThumbnail || !targetThumbnail) throw new Error('No se pudo validar el par de fotos.');
  const r2 = getR2Client();
  const head = (key: string) => r2.send(new HeadObjectCommand({ Bucket: bucket, Key: key }), { abortSignal });

  await Promise.all([[source, target], [sourceThumbnail, targetThumbnail]].map(async ([from, to]) => {
    const original = await head(from);
    if (!original.ETag || !original.ContentLength || !original.ContentType?.startsWith('image/')) {
      throw new Error('No se pudo verificar la foto de origen.');
    }
    const current = await head(to).catch(error => {
      if (error?.$metadata?.httpStatusCode === 404) return null;
      throw error;
    });
    if (!current) {
      const copy = new CopyObjectCommand({
        Bucket: bucket, Key: to, CopySource: [bucket, ...from.split('/')].map(encodeURIComponent).join('/'),
        CopySourceIfMatch: original.ETag,
      });
      copy.middlewareStack.add(next => async args => {
        const request = args.request as { headers: Record<string, string> };
        request.headers['cf-copy-destination-if-none-match'] = '*';
        return next(args);
      }, { step: 'build' });
      await r2.send(copy, { abortSignal }).catch(error => {
        // Otra instancia pudo completar el mismo destino. Verificarlo igual.
        if (error?.$metadata?.httpStatusCode !== 412) throw error;
      });
    }
    const copied = current ?? await head(to);
    if (copied.ETag !== original.ETag || copied.ContentLength !== original.ContentLength ||
        copied.ContentType !== original.ContentType || copied.CacheControl !== original.CacheControl) {
      throw new Error('La copia de la foto no coincide con el origen.');
    }
  }));
}

// Lectura administrativa para editar sin depender del CORS del dominio público.
// La URL sólo identifica una clave del bucket configurado; nunca se hace fetch arbitrario.
export async function readImageForEditing(value: string): Promise<string> {
  const publicBase = process.env.R2_PUBLIC_URL;
  if (!publicBase) throw new HttpError(503, 'Almacenamiento no configurado.');
  const photo = resolveR2Photo(value);
  if (!photo) {
    throw new HttpError(400, 'La imagen no pertenece al almacenamiento de Centronea.');
  }
  const result = await getR2Client().send(new GetObjectCommand({ Bucket: process.env.R2_BUCKET_NAME, Key: photo.key }), {
    abortSignal: AbortSignal.timeout(10_000),
  });
  if ((result.ContentLength ?? 0) > MAX_EDITABLE_IMAGE_BYTES) {
    if (result.Body && 'destroy' in result.Body) result.Body.destroy();
    throw new HttpError(413, 'La foto es demasiado grande para el recorte alternativo.');
  }
  if (!/^image\/(jpeg|png|webp)$/.test(result.ContentType || '')) {
    if (result.Body && 'destroy' in result.Body) result.Body.destroy();
    throw new HttpError(400, 'Formato de imagen inválido.');
  }
  if (!result.Body) throw new Error('El almacenamiento no devolvió la imagen.');
  const bytes = await result.Body.transformToByteArray();
  if (bytes.byteLength > MAX_EDITABLE_IMAGE_BYTES) throw new HttpError(413, 'La foto es demasiado grande para el recorte alternativo.');
  return `data:${result.ContentType};base64,${Buffer.from(bytes).toString('base64')}`;
}

/**
 * Sube una imagen al bucket R2.
 */
export async function uploadImage(buffer: Buffer, mimeType: string, key: string, immutableRetry = false): Promise<string> {
  const r2 = getR2Client();
  const bucketName = process.env.R2_BUCKET_NAME;
  const publicBase = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');

  if (!bucketName || !publicBase) throw new HttpError(503, 'Almacenamiento no configurado.');

  try {
    await r2.send(new PutObjectCommand({
      Bucket: bucketName,
      Key: key,
      Body: buffer,
      ContentType: mimeType,
      CacheControl: 'public, max-age=31536000, immutable',
      ...(immutableRetry ? { IfNoneMatch: '*' } : {}),
    }));
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } } | null)?.$metadata?.httpStatusCode;
    if (!immutableRetry || status !== 412) throw error;
  }

  return `${publicBase}/${key}`;
}

interface ImageUpload {
  buffer: Buffer;
  mimeType: string;
}

/** Publica la URL original al completar ambas subidas. */
export async function uploadImagePair(image: ImageUpload, thumbnail: ImageUpload, key: string, immutableRetry = false) {
  const thumbnailKey = getThumbnailKey(key);
  if (!thumbnailKey) throw new HttpError(400, 'Ruta de imagen inválida.');
  const results = await Promise.allSettled([
    uploadImage(image.buffer, image.mimeType, key, immutableRetry),
    uploadImage(thumbnail.buffer, thumbnail.mimeType, thumbnailKey, immutableRetry),
  ]);
  const failure = results.find(result => result.status === 'rejected');
  if (failure?.status === 'rejected') {
    const publicBase = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');
    if (publicBase) {
      if (immutableRetry) {
        // Conservar la parte que pudo guardarse hasta que venza el plazo de reintento.
        const notBefore = new Date(Date.now() + ADMIN_OPERATION_LIFETIME_MS + ADMIN_OPERATION_CLOCK_SKEW_MS).toISOString();
        try { await enqueueMediaCleanup([`${publicBase}/${key}`], 'Subida incompleta.', notBefore); }
        catch { console.error('[upload] No se pudo encolar la limpieza diferida de la imagen incompleta.'); }
        throw failure.reason;
      }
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
  let skippedExternal = 0;
  const keys = [...new Set(imageUrls.map(value => {
    const photo = resolveR2Photo(value);
    if (!photo) { skippedExternal++; return []; }
    const { key } = photo;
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
