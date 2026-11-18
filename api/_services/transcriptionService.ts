import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { HttpError } from '../_lib/httpError.ts';
import type { TranscriptionCommand } from '../_schemas/mediaSchemas.ts';

interface TranscriptionRequest extends Pick<TranscriptionCommand, 'mimeType'> {
  audioBuffer: Buffer<ArrayBuffer>;
  prompt?: string;
}

interface TranscriptionProvider {
  id: string;
  transcribe(request: TranscriptionRequest): Promise<string>;
}

/** Una cadena vacía indica silencio confirmado. null habilita el respaldo. */
async function transcribeWithWhisper({ audioBuffer, mimeType }: TranscriptionRequest, apiKey: string): Promise<string | null> {
  try {
    const formData = new FormData();
    const audioBlob = new Blob([audioBuffer], { type: mimeType || 'audio/webm' });
    let filename = 'audio.webm';
    if (mimeType?.includes('mp4') || mimeType?.includes('m4a')) filename = 'audio.mp4';
    else if (mimeType?.includes('wav')) filename = 'audio.wav';
    else if (mimeType?.includes('ogg')) filename = 'audio.ogg';
    formData.append('file', audioBlob, filename);
    formData.append('model', 'whisper-large-v3-turbo');
    formData.append('language', 'es');
    formData.append('response_format', 'json');

    const response = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: formData,
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) return null;

    const body: unknown = await response.json();
    if (!body || typeof body !== 'object') return null;
    if ('text' in body && body.text != null && typeof body.text !== 'string') return null;
    const text = ('text' in body && typeof body.text === 'string' ? body.text : '').trim();
    const isSilence = /^(?:gracias(?:\.|\s*por\s*ver)?|subt[ií]tulos(?:\s*realizados)?.*|\.)$/i.test(text);
    return !text || text.toUpperCase().includes('SILENCE') || isSilence ? '' : text;
  } catch (error) {
    console.warn('[Transcription] Groq Whisper fallback a Gemini:', error instanceof Error ? error.message : error);
    return null;
  }
}

/**
 * Proveedor de Transcripción con Gemini 3.5 Flash Lite.
 * Implementa ITranscriptionProvider (SRP / LSP).
 */
export class GeminiTranscriptionProvider implements TranscriptionProvider {
  readonly id = 'gemini';
  readonly modelName: string;
  readonly apiKey: string | undefined;

  constructor(options: { modelName?: string; apiKey?: string } = {}) {
    this.modelName = options.modelName || 'gemini-3.6-flash';
    this.apiKey = options.apiKey || process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  }

  async transcribe({ audioBuffer, mimeType, prompt }: TranscriptionRequest): Promise<string> {
    if (!audioBuffer || audioBuffer.length < 2000) {
      return '';
    }

    const groqKey = process.env.GROQ_API_KEY;
    if (groqKey) {
      const text = await transcribeWithWhisper({ audioBuffer, mimeType }, groqKey);
      if (text !== null) return text;
    }

    const activeKey = this.apiKey || process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
    if (!activeKey) {
      throw new HttpError(503, 'Servicio de transcripción no configurado (falta GEMINI_API_KEY).');
    }

    const google = createGoogleGenerativeAI({ apiKey: activeKey });
    const candidateModels = [
      process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite',
      process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.6-flash',
      this.modelName,
    ].filter((v, i, a) => Boolean(v) && a.indexOf(v) === i);


    const defaultPrompt = (
      'Sos un transcriptor de voz preciso para Centronea Concesionaria. ' +
      'Transcribí exactamente lo que dijo el usuario en español. ' +
      'Devolvé ÚNICAMENTE las palabras habladas, sin comillas, sin introducciones, sin aclaraciones ni explicaciones. ' +
      'Si no se escucha voz humana inteligible, o solo hay silencio o ruido de fondo, respondé exactamente con: SILENCE'
    );

    let rawText = '';
    let lastError: unknown = null;

    const signal = AbortSignal.timeout(12000);
    for (const modelName of candidateModels) {
      signal.throwIfAborted();
      try {
        const model = google(modelName);
        const result = await generateText({
          model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt || defaultPrompt },
                { type: 'file', data: audioBuffer, mediaType: mimeType || 'audio/webm' },
              ],
            },
          ],
          maxRetries: 0,
          maxOutputTokens: 1000,
          abortSignal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
        });

        rawText = (result.text || '').trim();
        break;
      } catch (err) {
        lastError = err;
        const message = err instanceof Error ? err.message : String(err);
        console.warn(`[Transcription Fallback] Modelo ${modelName} no disponible (${message}), probando siguiente...`);
      }
    }

    if (!rawText && lastError) {
      console.error('[Transcription Error] Fallaron todos los modelos candidatos:', lastError);
      throw new HttpError(503, 'Servicio de transcripción ocupado. Por favor reintentá.');
    }

    const isSilent = rawText.toUpperCase().includes('SILENCE') || rawText === 'NO_SPEECH';
    return isSilent ? '' : rawText.replace(/^["']|["']$/g, '').trim();
  }
}

/**
 * Registro y Fábrica de Proveedores de Transcripción (Open/Closed Principle - OCP).
 * Permite registrar nuevos motores de IA (ej: Whisper, Claude, etc.) sin modificar el controlador ni el servicio.
 */
class TranscriptionProviderRegistry {
  private readonly providers = new Map<string, TranscriptionProvider>();
  private defaultProviderId = 'gemini';

  constructor() {
    // Registrar proveedor por defecto
    this.register('gemini', new GeminiTranscriptionProvider());
  }

  register(id: string, provider: TranscriptionProvider) {
    if (!provider || typeof provider.transcribe !== 'function') {
      throw new Error(`El proveedor '${id}' debe implementar el método transcribe({ audioBuffer, mimeType, prompt }).`);
    }
    this.providers.set(id.toLowerCase(), provider);
  }

  get(id?: string): TranscriptionProvider {
    const key = (id || this.defaultProviderId).toLowerCase();
    const provider = this.providers.get(key);
    if (!provider) {
      throw new HttpError(400, `Proveedor de transcripción '${id}' no encontrado.`);
    }
    return provider;
  }

  setDefault(id: string) {
    const key = id.toLowerCase();
    if (!this.providers.has(key)) {
      throw new Error(`Proveedor '${id}' no está registrado.`);
    }
    this.defaultProviderId = key;
  }
}

// Instancia singleton compartida del registro
export const transcriptionRegistry = new TranscriptionProviderRegistry();

export async function transcribeAudio({ audioBuffer, mimeType = 'audio/webm', prompt, providerId }: {
  audioBuffer?: Buffer<ArrayBuffer> | null; mimeType?: string; prompt?: string; providerId?: string;
}): Promise<string> {
  if (!audioBuffer || audioBuffer.length === 0) {
    return '';
  }

  const provider = transcriptionRegistry.get(providerId);
  return await provider.transcribe({ audioBuffer, mimeType, prompt });
}
