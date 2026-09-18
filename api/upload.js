import { removeUnusedImages } from './_services/autoService.js';
import { base64Schema } from './_schemas/mediaSchemas.js';
import { createRouter, apiHandler, HttpError } from './_lib/apiHandler.js';
import { uploadImage } from './_services/storageService.js';
import { uploadSchema, uploadDeleteSchema } from './_schemas/uploadSchemas.js';

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

export default createRouter({
  // POST: Subir imagen a Cloudflare R2 (Protegido y validado)
  POST: apiHandler({ auth: true, body: uploadSchema }, async (req, res) => {
    const { dataUrl, autoId } = req.body;

    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      throw new HttpError(400, 'Formato de imagen inválido.');
    }

    const mimeType = match[1].toLowerCase();
    const buffer = Buffer.from(base64Schema.parse(match[2]), 'base64');

    const signatures = {
      'image/jpeg': buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
      'image/png': buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
      'image/webp': buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP',
    };
    if (!signatures[mimeType]) throw new HttpError(400, 'El contenido no corresponde al formato de imagen.');

    let ext = 'webp';
    if (mimeType.includes('jpeg') || mimeType.includes('jpg')) {
      ext = 'jpg';
    } else if (mimeType.includes('png')) {
      ext = 'png';
    } else if (mimeType.includes('webp')) {
      ext = 'webp';
    }

    const folder = autoId ? `autos/${autoId}` : 'autos/uploads';
    const key = `${folder}/foto-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}.${ext}`;

    const publicUrl = await uploadImage(buffer, mimeType, key);
    return res.status(200).json({ ok: true, url: publicUrl, key });
  }),

  // DELETE: Eliminar imágenes de Cloudflare R2 (Protegido y validado)
  DELETE: apiHandler({ auth: true, body: uploadDeleteSchema }, async (req, res) => {
    const { urls } = req.body;
    await removeUnusedImages(urls);
    return res.status(200).json({ ok: true });
  }),
});

