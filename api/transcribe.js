import { z } from 'zod';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { transcribeAudio } from './_services/transcriptionService.js';

const transcribeSchema = z.object({
  audio: z.string().min(1, 'Audio base64 requerido'),
  mimeType: z.string().optional().default('audio/webm'),
  prompt: z.string().optional(),
  provider: z.string().optional(),
});

export const config = {
  maxDuration: 30,
};

export default createRouter({
  POST: apiHandler({ body: transcribeSchema }, async (req, res) => {
    const { audio, mimeType, prompt, provider } = req.body;
    const audioBuffer = Buffer.from(audio, 'base64');

    const text = await transcribeAudio({
      audioBuffer,
      mimeType,
      prompt,
      providerId: provider,
    });

    return res.json({ text });
  }),
});
