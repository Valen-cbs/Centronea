import { createResponseStream } from './_lib/responseStream.js';
import { createRouter, apiHandler, HttpError } from './_lib/apiHandler.js';
import { enforceRateLimit } from './_lib/rateLimiter.js';
import { ttsSchema } from './_schemas/mediaSchemas.js';
import { cleanTextForSpeech } from '../shared/speechCleaner.js';
import { synthesizeSpeech } from './_services/speechService.js';

export const config = { maxDuration: 30 };
const PUBLIC_SPEECH_PHRASES = new Set([
  'Hola',
  'Hola.',
  'Hola, soy CentroAI.',
  '¿En qué puedo ayudarte?',
  'Gracias por tu consulta.',
]);

const handleTTS = apiHandler(async (req, res) => {
  const input = ttsSchema.parse(req.method === 'GET' ? req.query : req.body);
  await enforceRateLimit(req, res, 'tts');
  const text = cleanTextForSpeech(input.text);
  if (!text) throw new HttpError(400, 'El texto a sintetizar es requerido.');

  // Solo frases genéricas exactas pueden compartirse entre visitantes.
  // Evaluar la entrada original evita cachear datos personales limpiados del texto.
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method === 'GET' && PUBLIC_SPEECH_PHRASES.has(input.text)) {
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
    res.setHeader('Cache-Control', 'private, no-store');
    throw new HttpError(503, 'No se pudo generar el audio de voz.');
  } finally {
    connection.dispose();
  }
});
export default createRouter({ GET: handleTTS, POST: handleTTS });
