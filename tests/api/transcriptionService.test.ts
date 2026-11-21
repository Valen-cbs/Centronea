import { describe, it, expect, vi } from 'vitest';
import {
  transcriptionRegistry,
  transcribeAudio,
  GeminiTranscriptionProvider,
} from '../../api/_services/transcriptionService.js';
import { HttpError } from '../../api/_lib/httpError.js';

describe('api/_services/transcriptionService.js', () => {
  describe('transcriptionRegistry', () => {
    it('provides the default gemini provider', () => {
      const provider = transcriptionRegistry.get();
      expect(provider).toBeInstanceOf(GeminiTranscriptionProvider);
      expect(provider.id).toBe('gemini');
    });

    it('allows registering a custom provider and retrieving it', () => {
      const mockProvider = {
        id: 'whisper-local',
        transcribe: vi.fn().mockResolvedValue('Hola desde Whisper'),
      };

      transcriptionRegistry.register('whisper-local', mockProvider);
      expect(transcriptionRegistry.get('whisper-local')).toBe(mockProvider);
    });

    it('rejects registering an invalid provider without transcribe function', () => {
      expect(() => {
        Reflect.apply(transcriptionRegistry.register, transcriptionRegistry, ['invalid', {}]);
      }).toThrow(/debe implementar el método transcribe/);
    });

    it('throws HttpError 400 when requesting an unknown provider', () => {
      expect(() => {
        transcriptionRegistry.get('non-existent-provider');
      }).toThrow(HttpError);
    });
  });

  describe('transcribeAudio', () => {
    it('returns empty string if audioBuffer is empty or nullish', async () => {
      expect(await transcribeAudio({ audioBuffer: null })).toBe('');
      expect(await transcribeAudio({ audioBuffer: Buffer.alloc(0) })).toBe('');
    });

    it('delegates to the selected provider when audioBuffer is provided', async () => {
      const mockProvider = {
        id: 'mock-engine',
        transcribe: vi.fn().mockResolvedValue('Quiero comprar una camioneta'),
      };
      transcriptionRegistry.register('mock-engine', mockProvider);

      const buffer = Buffer.from('fake-audio-recording-data');
      const text = await transcribeAudio({
        audioBuffer: buffer,
        mimeType: 'audio/webm',
        prompt: 'Prompt de prueba',
        providerId: 'mock-engine',
      });

      expect(text).toBe('Quiero comprar una camioneta');
      expect(mockProvider.transcribe).toHaveBeenCalledWith({
        audioBuffer: buffer,
        mimeType: 'audio/webm',
        prompt: 'Prompt de prueba',
      });
    });
  });

  describe('GeminiTranscriptionProvider', () => {
    it('returns empty string if audioBuffer is smaller than 2000 bytes', async () => {
      const provider = new GeminiTranscriptionProvider();
      const result = await provider.transcribe({
        audioBuffer: Buffer.alloc(1500),
        mimeType: 'audio/webm',
      });
      expect(result).toBe('');
    });

    it('uses Groq Whisper when GROQ_API_KEY is present and maps mimeType to proper filename', async () => {
      const originalGroqKey = process.env.GROQ_API_KEY;
      process.env.GROQ_API_KEY = 'mock-groq-key';

      const captured: { form?: FormData } = {};
      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockImplementation(async (url, options) => {
        if (typeof url === 'string' && url.includes('groq.com')) {
          captured.form = options.body;
          return {
            ok: true,
            json: async () => ({ text: 'Fiat Cronos 2023 1.3 Drive' }),
          };
        }
        return { ok: false };
      });

      try {
        const provider = new GeminiTranscriptionProvider();
        const buffer = Buffer.alloc(3000, 1);
        const result = await provider.transcribe({
          audioBuffer: buffer,
          mimeType: 'audio/mp4',
        });

        expect(result).toBe('Fiat Cronos 2023 1.3 Drive');
        const fileEntry = captured.form?.get('file');
        expect(fileEntry instanceof File ? fileEntry.name : undefined).toBe('audio.mp4');
      } finally {
        if (originalGroqKey) {
          process.env.GROQ_API_KEY = originalGroqKey;
        } else {
          delete process.env.GROQ_API_KEY;
        }
        globalThis.fetch = originalFetch;
      }
    });

    it('filters out Whisper silence hallucinations like "Gracias." or "Subtítulos" returning empty string', async () => {
      const originalGroqKey = process.env.GROQ_API_KEY;
      process.env.GROQ_API_KEY = 'mock-groq-key';

      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockImplementation(async (url) => {
        if (typeof url === 'string' && url.includes('groq.com')) {
          return {
            ok: true,
            json: async () => ({ text: 'Gracias.' }),
          };
        }
        return { ok: false };
      });

      try {
        const provider = new GeminiTranscriptionProvider();
        const buffer = Buffer.alloc(3000, 1);
        const result = await provider.transcribe({
          audioBuffer: buffer,
          mimeType: 'audio/webm',
        });
        expect(result).toBe('');
      } finally {
        if (originalGroqKey) {
          process.env.GROQ_API_KEY = originalGroqKey;
        } else {
          delete process.env.GROQ_API_KEY;
        }
        globalThis.fetch = originalFetch;
      }
    });

    it('descarta una despedida inventada con silencio sin pedirle a otro modelo que complete el audio', async () => {
      vi.stubEnv('GROQ_API_KEY', 'mock-groq-key');
      vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'mock-google-key');
      const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json({
        text: 'Gracias por ver el video.',
        segments: [{ text: 'Gracias por ver el video.', no_speech_prob: .92, avg_logprob: -1.4 }],
      }));
      vi.stubGlobal('fetch', fetch);
      try {
        await expect(transcribeAudio({
          audioBuffer: Buffer.alloc(3000, 1),
          context: 'admin',
          vocabulary: 'Ford Ranger',
        })).resolves.toBe('');
        expect(fetch).toHaveBeenCalledOnce();
        const form = fetch.mock.lastCall?.[1]?.body;
        expect(form).toBeInstanceOf(FormData);
        if (!(form instanceof FormData)) throw new Error('Se esperaba un formulario de audio');
        expect(form.get('language')).toBe('es');
        expect(form.get('prompt')).toBe('Español de Argentina. Ficha de un vehículo. Ford Ranger');
      } finally {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
      }
    });

  });
});

