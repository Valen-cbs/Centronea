import { z } from 'zod';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';

const transcribeSchema = z.object({
  audio: z.string().min(1, 'Audio base64 requerido'),
  mimeType: z.string().optional().default('audio/webm'),
});

export const config = {
  maxDuration: 30,
};

export default createRouter({
  POST: apiHandler({ body: transcribeSchema }, async (req, res) => {
    const { audio, mimeType } = req.body;
    const audioBuffer = Buffer.from(audio, 'base64');

    const googleApiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
    if (!googleApiKey) {
      return res.status(503).json({ error: 'Servicio de transcripción no configurado.' });
    }

    const google = createGoogleGenerativeAI({ apiKey: googleApiKey });
    const model = google('gemini-3.5-flash-lite');

    try {
      const result = await generateText({
        model,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Sos un transcriptor de voz preciso para Centronea Concesionaria. Transcribí exactamente lo que dijo el usuario en español. Devolvé ÚNICAMENTE las palabras habladas, sin comillas, sin introducciones, sin aclaraciones ni explicaciones. Si no se escucha voz humana inteligible, o solo hay silencio/ruido de fondo, respondé exactamente con: SILENCE',
              },
              {
                type: 'file',
                data: audioBuffer,
                mediaType: mimeType || 'audio/webm',
              },
            ],
          },
        ],
      });

      const rawText = (result.text || '').trim();
      const isSilent = rawText.toUpperCase().includes('SILENCE') || rawText === 'NO_SPEECH';
      const cleanText = isSilent ? '' : rawText.replace(/^["']|["']$/g, '').trim();

      return res.json({ text: cleanText });
    } catch (err) {
      console.error('[Transcribe API] Error al transcribir:', err);
      return res.status(500).json({ error: 'No se pudo transcribir el audio.' });
    }
  }),
});
