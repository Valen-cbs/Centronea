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
        transcriptionRegistry.register('invalid', {});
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

      let capturedFormData = null;
      const originalFetch = globalThis.fetch;
      globalThis.fetch = vi.fn().mockImplementation(async (url, options) => {
        if (typeof url === 'string' && url.includes('groq.com')) {
          capturedFormData = options.body;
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
        const fileEntry = capturedFormData?.get('file');
        expect(fileEntry?.name).toBe('audio.mp4');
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
        const provider = new GeminiTranscriptionProvider({ apiKey: '' });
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

  });
});

