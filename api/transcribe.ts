import { transcribeSchema, transcriptionOptionsSchema } from './_schemas/mediaSchemas.ts';
import { createRouter, apiHandler } from './_lib/apiHandler.ts';
import { transcribeAudio } from './_services/transcriptionService.ts';
import { verifyToken } from './_lib/auth.ts';
import { HttpError } from './_lib/httpError.ts';
import { withServerTiming } from './_lib/serverTiming.ts';
import { AUDIO_BINARY_CONTENT_TYPE, AUDIO_VOCABULARY_LIMIT, MAX_AUDIO_BYTES, transcriptionHeaders } from '../shared/mediaTransport.ts';

export const config = {
  maxDuration: 30,
};

function decodeVocabulary(header: string | string[] | undefined) {
  if (header === undefined) return undefined;
  try {
    if (typeof header === 'string' && header.length <= AUDIO_VOCABULARY_LIMIT * 12) return decodeURIComponent(header);
  } catch { /* La cabecera podría contener escapes inválidos. */ }
  throw new HttpError(400, 'Vocabulario de dictado inválido.');
}

function readBinaryAudio(body: unknown): Buffer<ArrayBuffer> {
  if (!Buffer.isBuffer(body) || !(body.buffer instanceof ArrayBuffer) || !body.byteLength) {
    throw new HttpError(400, 'El audio es obligatorio.');
  }
  if (body.byteLength > MAX_AUDIO_BYTES) throw new HttpError(413, 'La grabación es demasiado grande.');
  return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
}

const finalTranscription = apiHandler({ rateLimit: 'transcribe' }, async (req, res) => {
  const binary = req.headers['content-type'] === AUDIO_BINARY_CONTENT_TYPE;
  const legacy = binary ? null : transcribeSchema.parse(req.body ?? {});
  const { mimeType, provider, context, vocabulary } = legacy ?? transcriptionOptionsSchema.parse({
    mimeType: req.headers[transcriptionHeaders.mimeType],
    provider: req.headers[transcriptionHeaders.provider],
    context: req.headers[transcriptionHeaders.context],
    vocabulary: decodeVocabulary(req.headers[transcriptionHeaders.vocabulary]),
  });
  if (context === 'admin') {
    try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
  }
  const text = await withServerTiming(res, 'transcribe', async measure => {
    const audioBuffer = await measure('audio-input', async () => legacy
      ? Buffer.from(legacy.audio, 'base64') : readBinaryAudio(req.body));
    return transcribeAudio({
      audioBuffer, mimeType, providerId: provider, context,
      ...(context === 'admin' && vocabulary && { vocabulary }),
    });
  });
  res.json({ text });
});

const retiredPreview = apiHandler(() => {
  throw new HttpError(410, 'Actualizá la página para continuar con el dictado.');
});

export default createRouter({
  POST: (req, res) => (req.query?.preview !== undefined ? retiredPreview : finalTranscription)(req, res),
});
