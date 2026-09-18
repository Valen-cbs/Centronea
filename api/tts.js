import { once } from 'node:events';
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
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(25000)]);
  const onClose = () => { if (!res.writableEnded) controller.abort(); };
  res.on('close', onClose);
  try {
    for await (const chunk of synthesizeSpeech({ ...input, text, signal })) {
      signal.throwIfAborted();
      if (!res.headersSent) res.setHeader('Content-Type', 'audio/mpeg');
      if (!res.write(chunk)) await once(res, 'drain', { signal });
    }
    res.end();
  } catch (error) {
    if (controller.signal.aborted) return;
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    throw new HttpError(503, 'No se pudo generar el audio de voz.');
  } finally {
    controller.abort();
    res.off('close', onClose);
  }
});
export default createRouter({ GET: handleTTS, POST: handleTTS });
