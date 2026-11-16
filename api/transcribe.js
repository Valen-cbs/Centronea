import { transcribeSchema } from './_schemas/mediaSchemas.js';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { transcribeAudio } from './_services/transcriptionService.js';

export const config = {
  maxDuration: 30,
};

export default createRouter({
  POST: apiHandler({ body: transcribeSchema, rateLimit: 'transcribe' }, async (req, res) => {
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
