import { removeOrQueueUnusedImages } from './_services/autoService.ts';
import { randomUUID } from 'node:crypto';
import { base64Schema } from './_schemas/mediaSchemas.ts';
import { createRouter, apiHandler, HttpError } from './_lib/apiHandler.ts';
import { uploadImage, uploadImagePair, readImageForEditing } from './_services/storageService.ts';
import { uploadSchema, uploadDeleteSchema, uploadReadSchema } from './_schemas/uploadSchemas.ts';
import { fitsPhotoTransport } from '../shared/mediaTransport.ts';

function decodeImage(dataUrl: string) {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new HttpError(400, 'Formato de imagen inválido.');
  const mimeType = match[1].toLowerCase();
  const buffer = Buffer.from(base64Schema.parse(match[2]), 'base64');
  if (mimeType !== 'image/jpeg' && mimeType !== 'image/png' && mimeType !== 'image/webp') {
    throw new HttpError(400, 'El contenido no corresponde al formato de imagen.');
  }
  const signatures = {
    'image/jpeg': buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
    'image/png': buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'image/webp': buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP',
  };
  if (!signatures[mimeType]) throw new HttpError(400, 'El contenido no corresponde al formato de imagen.');
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[mimeType];
  return { buffer, mimeType, ext };
}

export default createRouter({
  GET: apiHandler({ auth: true, query: uploadReadSchema }, async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const started = performance.now();
    const dataUrl = await readImageForEditing(req.query.url);
    res.setHeader('Server-Timing', `r2-read;dur=${Math.round(performance.now() - started)}`);
    return res.status(200).json({ dataUrl });
  }),
  // POST: Subir imagen a Cloudflare R2 (Protegido y validado)
  POST: apiHandler({ auth: true, body: uploadSchema }, async (req, res) => {
    const { dataUrl, thumbnailDataUrl, autoId } = req.body;
    if (!fitsPhotoTransport(req.body)) throw new HttpError(413, 'Las imágenes superan el tamaño permitido para subir.');
    // Validate both inputs before sending either object to storage.
    const started = performance.now();
    const image = decodeImage(dataUrl);
    const thumbnail = thumbnailDataUrl ? decodeImage(thumbnailDataUrl) : null;
    if (thumbnail && image.mimeType !== thumbnail.mimeType) {
      throw new HttpError(400, 'Los formatos de las imágenes deben coincidir.');
    }
    const folder = autoId ? `autos/${autoId}` : 'autos/uploads';
    const key = `${folder}/foto-${randomUUID()}${thumbnail ? '-full' : ''}.${image.ext}`;
    const validated = performance.now();
    const publicUrl = thumbnail
      ? await uploadImagePair(image, thumbnail, key)
      : await uploadImage(image.buffer, image.mimeType, key);
    res.setHeader('Server-Timing', `image-validation;dur=${Math.round(validated - started)}, r2-write;dur=${Math.round(performance.now() - validated)}`);
    return res.status(200).json({ ok: true, url: publicUrl, key });
  }),

  // DELETE: Eliminar imágenes de Cloudflare R2 (Protegido y validado)
  DELETE: apiHandler({ auth: true, body: uploadDeleteSchema }, async (req, res) => {
    const { urls } = req.body;
    await removeOrQueueUnusedImages(urls);
    return res.status(200).json({ ok: true });
  }),
});

