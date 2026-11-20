import { transcribeSchema } from './_schemas/mediaSchemas.ts';
import { createRouter, apiHandler } from './_lib/apiHandler.ts';
import { transcribeAudio } from './_services/transcriptionService.ts';
import { verifyToken } from './_lib/auth.ts';
import { HttpError } from './_lib/httpError.ts';

export const config = {
  maxDuration: 30,
};

export default createRouter({
  POST: apiHandler({ body: transcribeSchema, rateLimit: 'transcribe' }, async (req, res) => {
    const { audio, mimeType, provider, context } = req.body;
    if (context === 'admin') {
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
    }
    const audioBuffer = Buffer.from(audio, 'base64');

    const text = await transcribeAudio({
      audioBuffer,
      mimeType,
      providerId: provider,
      ...(context && { context }),
    });

    return res.json({ text });
  }),
});
