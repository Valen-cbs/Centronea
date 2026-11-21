/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useVoiceInput } from '../../src/hooks/useVoiceInput.js';
import type { AudioCapture } from '../../src/services/audio/audioRecorder.js';
import type { TranscriptionService } from '../../src/services/audio/transcriptionService.js';

afterEach(() => vi.useRealTimers());

function setupRecording() {
  vi.useFakeTimers();
  const audio = new Blob([new Uint8Array(3000)], { type: 'audio/webm' });
  const recorder = {
    start: vi.fn<AudioCapture['start']>().mockResolvedValue(null),
    stop: vi.fn<AudioCapture['stop']>().mockResolvedValue(audio),
    cancel: vi.fn(),
    isRecording: () => true,
    releaseHardware: vi.fn(),
  } satisfies AudioCapture;
  const service = {
    transcribe: vi.fn<TranscriptionService['transcribe']>().mockResolvedValue('Ford Ranger. No, Ford Maverick.'),
    getWebSpeech: vi.fn<NonNullable<TranscriptionService['getWebSpeech']>>().mockReturnValue(null),
  } satisfies TranscriptionService;
  const onFinalTranscript = vi.fn<(text: string) => void>();
  const { result } = renderHook(() => useVoiceInput({
    transcriptionMode: 'recording',
    transcriptionContext: 'admin',
    recorder,
    transcriptionService: service,
    onFinalTranscript,
  }));
  return { result, recorder, service, audio, onFinalTranscript };
}

it('mantiene una única captura durante una pausa y transcribe al finalizar', async () => {
  const { result, recorder, service, audio, onFinalTranscript } = setupRecording();
  await act(async () => { await result.current.startListening(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
  expect(result.current.isListening).toBe(true);
  expect(recorder.start).toHaveBeenCalledOnce();
  expect(recorder.stop).not.toHaveBeenCalled();
  expect(service.getWebSpeech).not.toHaveBeenCalled();
  expect(service.transcribe).not.toHaveBeenCalled();
  await act(async () => { await result.current.stopListening(); });
  expect(recorder.stop).toHaveBeenCalledOnce();
  expect(service.transcribe).toHaveBeenCalledExactlyOnceWith(audio, { context: 'admin', signal: expect.any(AbortSignal) });
  expect(onFinalTranscript).toHaveBeenCalledExactlyOnceWith('Ford Ranger. No, Ford Maverick.');
});

it.each(['transcribir', 'descartar'])('al llegar a dos minutos espera antes de %s la grabación', async action => {
  const { result, recorder, service, audio, onFinalTranscript } = setupRecording();
  await act(async () => { await result.current.startListening(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(119_999); });
  expect(result.current.isListening).toBe(true);
  expect(recorder.stop).not.toHaveBeenCalled();
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(recorder.stop).toHaveBeenCalledOnce();
  expect(result.current.isListening).toBe(false);
  expect(result.current.isRecordingReady).toBe(true);
  expect(service.transcribe).not.toHaveBeenCalled();
  await act(async () => {
    if (action === 'transcribir') await result.current.stopListening();
    else result.current.cancelListening();
  });
  expect(result.current.isRecordingReady).toBe(false);
  expect(recorder.stop).toHaveBeenCalledOnce();
  if (action === 'transcribir') {
    expect(service.transcribe).toHaveBeenCalledExactlyOnceWith(audio, { context: 'admin', signal: expect.any(AbortSignal) });
    expect(onFinalTranscript).toHaveBeenCalledOnce();
  } else {
    expect(service.transcribe).not.toHaveBeenCalled();
    expect(onFinalTranscript).not.toHaveBeenCalled();
  }
});
