import { removeOrQueueUnusedImages } from './_services/autoService.ts';
import { createHash, randomUUID } from 'node:crypto';
import { assertOperationAge } from './_lib/adminOperation.ts';
import { base64Schema } from './_schemas/mediaSchemas.ts';
import { createRouter, apiHandler, HttpError, type ApiRequest } from './_lib/apiHandler.ts';
import { uploadImage, uploadImagePair, readImageForEditing } from './_services/storageService.ts';
import { binaryUploadSchema, uploadSchema, uploadDeleteSchema, uploadReadSchema } from './_schemas/uploadSchemas.ts';
import { fitsPhotoTransport, MAX_EDITABLE_IMAGE_BYTES, PHOTO_BINARY_CONTENT_TYPE, photoUploadHeaders } from '../shared/photoUploadTransport.ts';

function decodeImage(dataUrl: string) {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new HttpError(400, 'Formato de imagen inválido.');
  return validateImage(Buffer.from(base64Schema.parse(match[2]), 'base64'), match[1]);
}

function validateImage(buffer: Buffer, mimeType: string) {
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

function readUpload(req: ApiRequest) {
  if (req.headers['content-type'] !== PHOTO_BINARY_CONTENT_TYPE) {
    const body = uploadSchema.parse(req.body);
    if (!fitsPhotoTransport(body)) throw new HttpError(413, 'Las imágenes superan el tamaño permitido para subir.');
    return { ...body, image: decodeImage(body.dataUrl), thumbnail: body.thumbnailDataUrl ? decodeImage(body.thumbnailDataUrl) : null };
  }

  const operationId = req.headers[photoUploadHeaders.operationId];
  const index = req.headers[photoUploadHeaders.operationIndex];
  const { mimeType, fullLength, autoId, operation } = binaryUploadSchema.parse({
    mimeType: req.headers[photoUploadHeaders.mimeType],
    fullLength: req.headers[photoUploadHeaders.fullLength],
    autoId: req.headers[photoUploadHeaders.autoId],
    operation: operationId !== undefined || index !== undefined ? { id: operationId, index } : undefined,
  });
  const body: unknown = req.body;
  if (!Buffer.isBuffer(body) || !body.length || (fullLength !== undefined && fullLength >= body.length)) {
    throw new HttpError(400, 'Formato de imagen inválido.');
  }
  if (body.length > MAX_EDITABLE_IMAGE_BYTES) throw new HttpError(413, 'Las imágenes superan el tamaño permitido para subir.');
  return {
    autoId, operation, dataUrl: undefined, thumbnailDataUrl: undefined,
    image: validateImage(fullLength === undefined ? body : body.subarray(0, fullLength), mimeType),
    thumbnail: fullLength === undefined ? null : validateImage(body.subarray(fullLength), mimeType),
  };
}

function asDataUrl(image: ReturnType<typeof validateImage>) {
  return `data:${image.mimeType};base64,${image.buffer.toString('base64')}`;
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
  POST: apiHandler({ auth: true }, async (req, res) => {
    // Validate both inputs before sending either object to storage.
    const started = performance.now();
    const upload = readUpload(req);
    const { autoId, operation, image, thumbnail } = upload;
    if (operation) assertOperationAge(operation.id);
    if (thumbnail && image.mimeType !== thumbnail.mimeType) {
      throw new HttpError(400, 'Los formatos de las imágenes deben coincidir.');
    }
    const folder = autoId ? `autos/${autoId}` : 'autos/uploads';
    // Los reintentos antiguos y nuevos comparten URL para los mismos bytes.
    const hex = operation && createHash('sha256').update(`${operation.id}:${operation.index}\0`)
      .update(upload.dataUrl ?? asDataUrl(image)).update('\0')
      .update(upload.thumbnailDataUrl ?? (thumbnail ? asDataUrl(thumbnail) : '')).digest('hex');
    const fileId = hex ? `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}` : randomUUID();
    const key = `${folder}/foto-${fileId}${thumbnail ? '-full' : ''}.${image.ext}`;
    const validated = performance.now();
    const publicUrl = thumbnail
      ? await (operation ? uploadImagePair(image, thumbnail, key, true) : uploadImagePair(image, thumbnail, key))
      : await (operation ? uploadImage(image.buffer, image.mimeType, key, true) : uploadImage(image.buffer, image.mimeType, key));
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

