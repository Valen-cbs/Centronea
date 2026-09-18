import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { HttpError } from '../_lib/httpError.js';

/**
 * @typedef {Object} TranscriptionRequest
 * @property {Buffer} audioBuffer - Buffer binario del audio grabado.
 * @property {string} mimeType - Formato MIME (ej. 'audio/webm', 'audio/mp4').
 * @property {string} [prompt] - Contexto u orientaciones opcionales para la transcripción.
 */

/**
 * @typedef {Object} ITranscriptionProvider
 * @property {string} id - Identificador del proveedor.
 * @property {(req: TranscriptionRequest) => Promise<string>} transcribe - Método de transcripción.
 */

/**
 * Proveedor de Transcripción con Gemini 3.5 Flash Lite.
 * Implementa ITranscriptionProvider (SRP / LSP).
 */
export class GeminiTranscriptionProvider {
  constructor(options = {}) {
    this.id = 'gemini';
    this.modelName = options.modelName || 'gemini-3.5-flash-lite';
    this.apiKey = options.apiKey || process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  }

  async transcribe({ audioBuffer, mimeType, prompt }) {
    if (!audioBuffer || audioBuffer.length < 2000) {
      return '';
    }

    const activeKey = this.apiKey || process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
    if (!activeKey) {
      throw new HttpError(503, 'Servicio de transcripción no configurado (falta GEMINI_API_KEY).');
    }

    const google = createGoogleGenerativeAI({ apiKey: activeKey });
    const candidateModels = [
      this.modelName,
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-flash-lite-latest',
      'gemini-3.5-flash',
      'gemini-3.6-flash',
      'gemini-flash-latest',
    ].filter((v, i, a) => Boolean(v) && a.indexOf(v) === i);

    const defaultPrompt = (
      'Sos un transcriptor de voz preciso para Centronea Concesionaria. ' +
      'Transcribí exactamente lo que dijo el usuario en español. ' +
      'Devolvé ÚNICAMENTE las palabras habladas, sin comillas, sin introducciones, sin aclaraciones ni explicaciones. ' +
      'Si no se escucha voz humana inteligible, o solo hay silencio o ruido de fondo, respondé exactamente con: SILENCE'
    );

    let rawText = '';
    let lastError = null;

    const signal = AbortSignal.timeout(20000);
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
        console.warn(`[Transcription Fallback] Modelo ${modelName} no disponible (${err?.message}), probando siguiente...`);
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
  constructor() {
    /** @type {Map<string, ITranscriptionProvider>} */
    this.providers = new Map();
    this.defaultProviderId = 'gemini';

    // Registrar proveedor por defecto
    this.register('gemini', new GeminiTranscriptionProvider());
  }

  /**
   * Registra un nuevo proveedor de transcripción.
   * @param {string} id
   * @param {ITranscriptionProvider} provider
   */
  register(id, provider) {
    if (!provider || typeof provider.transcribe !== 'function') {
      throw new Error(`El proveedor '${id}' debe implementar el método transcribe({ audioBuffer, mimeType, prompt }).`);
    }
    this.providers.set(id.toLowerCase(), provider);
  }

  /**
   * Obtiene un proveedor registrado.
   * @param {string} [id]
   * @returns {ITranscriptionProvider}
   */
  get(id) {
    const key = (id || this.defaultProviderId).toLowerCase();
    const provider = this.providers.get(key);
    if (!provider) {
      throw new HttpError(400, `Proveedor de transcripción '${id}' no encontrado.`);
    }
    return provider;
  }

  /**
   * Establece el proveedor predeterminado.
   * @param {string} id
   */
  setDefault(id) {
    const key = id.toLowerCase();
    if (!this.providers.has(key)) {
      throw new Error(`Proveedor '${id}' no está registrado.`);
    }
    this.defaultProviderId = key;
  }
}

// Instancia singleton compartida del registro
export const transcriptionRegistry = new TranscriptionProviderRegistry();

/**
 * Servicio de Transcripción de Audio (Alta Cohesión / Bajo Acoplamiento).
 * 
 * @param {TranscriptionRequest & { providerId?: string }} params
 * @returns {Promise<string>} Texto transcripto limpio.
 */
export async function transcribeAudio({ audioBuffer, mimeType = 'audio/webm', prompt, providerId }) {
  if (!audioBuffer || audioBuffer.length === 0) {
    return '';
  }

  const provider = transcriptionRegistry.get(providerId);
  return await provider.transcribe({ audioBuffer, mimeType, prompt });
}
