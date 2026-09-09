import { S3Client, PutObjectCommand, DeleteObjectsCommand } from '@aws-sdk/client-s3';

/**
 * Instancia y devuelve el cliente S3 para Cloudflare R2.
 */
function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('Configuración de Cloudflare R2 incompleta en el servidor.');
  }

  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

/**
 * Sube una imagen al bucket R2.
 * @param {Buffer} buffer - Buffer de la imagen.
 * @param {string} mimeType - Tipo MIME (ej. 'image/jpeg').
 * @param {string} key - Ruta/Nombre del archivo en el bucket.
 * @returns {Promise<string>} La URL pública de la imagen subida.
 */
export async function uploadImage(buffer, mimeType, key) {
  const r2 = getR2Client();
  const bucketName = process.env.R2_BUCKET_NAME || 'centronea-fotos';
  const publicBase = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');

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

/**
 * Elimina una o más imágenes de Cloudflare R2 a partir de sus URLs públicas o keys.
 * @param {string[]} imageUrls - Array de URLs públicas o claves del bucket.
 */
export async function deleteImagesFromR2(imageUrls = []) {
  if (!Array.isArray(imageUrls) || !imageUrls.length) return;

  const publicBase = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');
  const keys = imageUrls
    .map((url) => {
      if (typeof url !== 'string' || !url.trim()) return null;
      const cleanUrl = url.trim();
      if (publicBase && cleanUrl.startsWith(publicBase)) {
        return cleanUrl.replace(`${publicBase}/`, '');
      }
      try {
        const parsed = new URL(cleanUrl);
        return parsed.pathname.replace(/^\//, '');
      } catch {
        return cleanUrl.replace(/^\//, '');
      }
    })
    .filter(Boolean);

  if (!keys.length) return;

  try {
    const r2 = getR2Client();
    const bucketName = process.env.R2_BUCKET_NAME || 'centronea-fotos';

    // R2 DeleteObjects permite hasta 1000 objetos por llamada
    await r2.send(
      new DeleteObjectsCommand({
        Bucket: bucketName,
        Delete: {
          Objects: keys.map((Key) => ({ Key })),
          Quiet: true,
        },
      })
    );
  } catch (err) {
    console.warn('[storageService] Advertencia al eliminar imágenes de R2:', err?.message || err);
  }
}

