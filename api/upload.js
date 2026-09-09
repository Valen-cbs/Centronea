import { createRouter, apiHandler, HttpError } from './_lib/apiHandler.js';
import { uploadImage, deleteImagesFromR2 } from './_services/storageService.js';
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
    const buffer = Buffer.from(match[2], 'base64');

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
    await deleteImagesFromR2(urls);
    return res.status(200).json({ ok: true });
  }),
});

