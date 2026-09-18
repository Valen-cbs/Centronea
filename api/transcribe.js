import { transcribeSchema } from './_schemas/mediaSchemas.js';
import { enforceRateLimit } from './_lib/rateLimiter.js';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { transcribeAudio } from './_services/transcriptionService.js';

export const config = {
  maxDuration: 30,
};

export default createRouter({
  POST: apiHandler({ body: transcribeSchema }, async (req, res) => {
    await enforceRateLimit(req, res, 'transcribe');
    const { audio, mimeType, provider } = req.body;
    const audioBuffer = Buffer.from(audio, 'base64');

    const text = await transcribeAudio({
      audioBuffer,
      mimeType,
      providerId: provider,
    });

    return res.json({ text });
  }),
});
