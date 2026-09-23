import { createResponseStream } from './_lib/responseStream.js';
import { createRouter, apiHandler, HttpError } from './_lib/apiHandler.js';
import { enforceRateLimit } from './_lib/rateLimiter.js';
import { ttsSchema } from './_schemas/mediaSchemas.js';
import { cleanTextForSpeech } from '../shared/speechCleaner.js';
import { synthesizeSpeech } from './_services/speechService.js';

export const config = { maxDuration: 30 };
const handleTTS = apiHandler(async (req, res) => {
  const input = ttsSchema.parse(req.method === 'GET' ? req.query : req.body);
  await enforceRateLimit(req, res, 'tts');
  const text = cleanTextForSpeech(input.text);
  if (!text) throw new HttpError(400, 'El texto a sintetizar es requerido.');

  // Cache perimetral para solicitudes GET breves (saludos, respuestas frecuentes)
  if (req.method === 'GET' && text.length < 500) {
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800');
  }

  const connection = createResponseStream(res, 25000);
  const { signal } = connection;
  try {
    for await (const chunk of synthesizeSpeech({ ...input, text, signal })) {
      signal.throwIfAborted();
      if (!res.headersSent) res.setHeader('Content-Type', 'audio/mpeg');
      await connection.write(chunk);
    }
    res.end();
  } catch (error) {
    if (connection.disconnected) return;
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    throw new HttpError(503, 'No se pudo generar el audio de voz.');
  } finally {
    connection.dispose();
  }
});
export default createRouter({ GET: handleTTS, POST: handleTTS });
