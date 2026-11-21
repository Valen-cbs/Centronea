import { transcribeSchema } from './_schemas/mediaSchemas.ts';
import type { TranscriptionCommand } from './_schemas/mediaSchemas.ts';
import { createRouter, apiHandler } from './_lib/apiHandler.ts';
import type { ApiResponse } from './_lib/apiHandler.ts';
import { transcribeAudio } from './_services/transcriptionService.ts';
import { verifyToken } from './_lib/auth.ts';
import { HttpError } from './_lib/httpError.ts';
import { MAX_DICTATION_PREVIEW_BYTES } from '../shared/mediaTransport.ts';

export const config = {
  maxDuration: 30,
};

async function respond({ audio, mimeType, provider, context, vocabulary }: TranscriptionCommand, res: ApiResponse, preview = false) {
  const audioBuffer = Buffer.from(audio, 'base64');
  if (preview && audioBuffer.length > MAX_DICTATION_PREVIEW_BYTES) throw new HttpError(413, 'Grabación demasiado extensa para la vista previa.');
  const text = await transcribeAudio({
    audioBuffer, mimeType, providerId: provider,
    ...(context && { context }),
    ...(context === 'admin' && vocabulary && { vocabulary }),
    ...(preview && { preview: true }),
  });
  res.json({ text });
}

const finalTranscription = apiHandler({ body: transcribeSchema, rateLimit: 'transcribe' }, async (req, res) => {
  if (req.body.context === 'admin') {
    try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
  }
  await respond(req.body, res);
});

const previewTranscription = apiHandler({ auth: true, body: transcribeSchema, rateLimit: 'transcribePreview' },
  (req, res) => respond({ ...req.body, context: 'admin' }, res, true));

export default createRouter({
  POST: (req, res) => (req.query?.preview === '1' ? previewTranscription : finalTranscription)(req, res),
});
