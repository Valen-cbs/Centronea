import { HttpError } from '../_lib/httpError.ts';
import { getProviderKey, transcribeWithModel } from './aiModelRegistry.ts';
import { getRuntimeAiPolicy, modelsFor } from './aiRuntimePolicy.ts';
import { beginAiAttempt } from './aiUsageService.ts';
import { isEmptyTranscript } from '../../shared/mediaTransport.ts';

interface TranscriptionRequest {
  audioBuffer: Buffer<ArrayBuffer>;
  mimeType: string;
  prompt?: string;
  context?: 'chat' | 'admin';
  preview?: boolean;
}

interface TranscriptionProvider {
  id: string;
  transcribe(request: TranscriptionRequest): Promise<string>;
}

const ADMIN_VEHICLE_DICTATION_PROMPT =
  'Ficha de vehículo en Argentina. Toyota Corolla, Hilux, Ford Ranger, Volkswagen Amarok, Chevrolet Tracker, Fiat Cronos, Peugeot, Renault, Nissan, Honda, Jeep, Citroën, Hyundai, Kia, Chery, BAIC, DFSK, Mercedes-Benz, BMW, Audi. Versión, año, kilometraje, kilómetros, mil dólares, millones de pesos, transmisión, cuotas.';

// Conserva el identificador del cliente anterior; los proveedores reales se eligen por política.
export class GeminiTranscriptionProvider implements TranscriptionProvider {
  readonly id = 'gemini';

  async transcribe({ audioBuffer, mimeType, prompt, context, preview = false }: TranscriptionRequest): Promise<string> {
    if (audioBuffer.length < 2000) return '';
    const workflow = context === 'admin' ? 'adminDictation' : 'chatDictation';
    const policy = await getRuntimeAiPolicy({ allowStale: preview });
    const total = AbortSignal.timeout(preview ? 5_000 : 16_000);
    let index = 0;
    let noSpeech = false;
    let uncertainText = '';
    for (const model of modelsFor(workflow, policy)) {
      const key = getProviderKey(model.provider);
      if (total.aborted || (preview && index > 0)) break;
      if (!key) continue;
      const signal = AbortSignal.any([total, AbortSignal.timeout(model.provider === 'groq' ? 5000 : 6000)]);
      const attempt = beginAiAttempt(workflow, `${model.provider}:${model.id}`, ++index);
      try {
        const result = await transcribeWithModel(model, key, { audioBuffer, mimeType, prompt, signal });
        attempt.usage(result.usage);
        attempt.finish('ok', undefined, result.seconds);
        const text = result.text.trim().replace(/^["']|["']$/g, '').trim();
        if (isEmptyTranscript(text) || (model.provider === 'groq' && /^(?:gracias|subt[ií]tulos)[.!]*$/i.test(text))) {
          if (preview || context !== 'admin') return '';
          noSpeech = true;
          continue;
        }
        if (!preview && context === 'admin' && result.uncertain) {
          uncertainText ||= text;
          continue;
        }
        return text;
      } catch (error) {
        attempt.finish(signal.aborted ? 'timeout' : 'error', error);
      }
    }
    // No describir como "ocupado" una falla real de proveedor: el usuario
    // necesita saber que el audio no pudo transcribirse y puede reintentar.
    if (uncertainText || noSpeech) return uncertainText;
    throw new HttpError(503, 'No pudimos transcribir el audio. Reintentá en unos segundos.');
  }
}

class TranscriptionProviderRegistry {
  private readonly providers = new Map<string, TranscriptionProvider>([['gemini', new GeminiTranscriptionProvider()]]);

  register(id: string, provider: TranscriptionProvider) {
    if (!provider || typeof provider.transcribe !== 'function') {
      throw new Error(`El proveedor '${id}' debe implementar el método transcribe({ audioBuffer, mimeType, prompt }).`);
    }
    this.providers.set(id.toLowerCase(), provider);
  }

  get(id = 'gemini'): TranscriptionProvider {
    const provider = this.providers.get(id.toLowerCase());
    if (!provider) throw new HttpError(400, `Proveedor de transcripción '${id}' no encontrado.`);
    return provider;
  }
}

export const transcriptionRegistry = new TranscriptionProviderRegistry();

export async function transcribeAudio({ audioBuffer, mimeType = 'audio/webm', prompt, providerId, context, preview, vocabulary }: {
  audioBuffer?: Buffer<ArrayBuffer> | null; mimeType?: string; prompt?: string; providerId?: string; context?: 'chat' | 'admin';
  preview?: boolean;
  vocabulary?: string;
}): Promise<string> {
  if (!audioBuffer?.length) return '';
  const hint = vocabulary?.replace(/[^\p{L}\p{N} .-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  const effectivePrompt = context === 'admin' ? [hint, ADMIN_VEHICLE_DICTATION_PROMPT].filter(Boolean).join('. ') : prompt;
  return transcriptionRegistry.get(providerId).transcribe({
    audioBuffer,
    mimeType,
    ...(effectivePrompt && { prompt: effectivePrompt }),
    ...(context && { context }),
    ...(preview && { preview }),
  });
}
