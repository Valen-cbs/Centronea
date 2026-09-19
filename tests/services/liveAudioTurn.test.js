import { expect, it, vi } from 'vitest';
import { isSilentTranscript, resolveUserTranscript, startLiveCapture } from '../../src/services/live/liveAudioTurn.js';

it.each(['', '  ', 'SILENCE', 'no_speech'])('recognizes silent live transcripts: %j', (value) => {
  expect(isSilentTranscript(value)).toBe(true);
});

it('prefers browser speech and stops the backup recorder without retranscribing', async () => {
  const recorder = { isRecording: () => true, stop: vi.fn().mockResolvedValue(new Blob()) };
  const transcriber = { transcribe: vi.fn() };
  expect(await resolveUserTranscript({ spokenText: '  Hola  ', capture: { recorder }, transcriber })).toBe('Hola');
  expect(recorder.stop).toHaveBeenCalledOnce();
  expect(transcriber.transcribe).not.toHaveBeenCalled();
});

it('uses the recording fallback and discards its result after closure', async () => {
  const recorder = { isRecording: () => true,
    stop: vi.fn().mockResolvedValue({ size: 2000 }) };
  const transcriber = { transcribe: vi.fn().mockResolvedValue('Consulta') };
  expect(await resolveUserTranscript({ capture: { recorder }, transcriber })).toBe('Consulta');
  let active = true;
  transcriber.transcribe.mockImplementation(async () => { active = false; return 'Tardía'; });
  expect(await resolveUserTranscript({ capture: { recorder }, transcriber, isActive: () => active })).toBe('');
});

it('starts analysis and backup recording from the same acquired stream', async () => {
  const stream = {};
  const recorder = { isRecording: () => false, start: vi.fn(), cancel: vi.fn() };
  const capture = { acquire: vi.fn().mockResolvedValue(stream), pause: vi.fn(), recorder };
  const startMicAnalysis = vi.fn();
  expect(await startLiveCapture({ capture, startMicAnalysis, isActive: () => true })).toBe(true);
  expect(startMicAnalysis).toHaveBeenCalledWith(stream);
  expect(recorder.start).toHaveBeenCalledWith(stream);
});
