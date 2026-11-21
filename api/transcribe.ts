import { transcribeSchema } from './_schemas/mediaSchemas.ts';
import { createRouter, apiHandler } from './_lib/apiHandler.ts';
import { transcribeAudio } from './_services/transcriptionService.ts';
import { verifyToken } from './_lib/auth.ts';
import { HttpError } from './_lib/httpError.ts';

export const config = {
  maxDuration: 30,
};

const finalTranscription = apiHandler({ body: transcribeSchema, rateLimit: 'transcribe' }, async (req, res) => {
  const { audio, mimeType, provider, context, vocabulary } = req.body;
  if (context === 'admin') {
    try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
  }
  const text = await transcribeAudio({
    audioBuffer: Buffer.from(audio, 'base64'),
    mimeType, providerId: provider, context,
    ...(context === 'admin' && vocabulary && { vocabulary }),
  });
  res.json({ text });
});

const retiredPreview = apiHandler(() => {
  throw new HttpError(410, 'Actualizá la página para continuar con el dictado.');
});

export default createRouter({
  POST: (req, res) => (req.query?.preview !== undefined ? retiredPreview : finalTranscription)(req, res),
});
