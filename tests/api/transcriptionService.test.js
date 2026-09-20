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
});
