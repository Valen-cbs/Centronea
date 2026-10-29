import { afterEach, expect, it, vi } from 'vitest';
import { neuralSpeechPlayer as player } from '../../src/services/audio/neuralSpeechPlayer.js';
import { chatApi } from '../../src/lib/apiClient.js';

afterEach(() => { player.stop(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('synthesizes labels together with their values and preserves numbers split across chunks', () => {
  const enqueue = vi.spyOn(player, 'enqueueSentence').mockImplementation(() => {});
  player.startStream();
  player.feedChunk('Marca: Toyota. Modelo: Corolla con motor 1.');
  player.feedChunk('8. La cuota es $ 3.498.');
  player.feedChunk('842. ');
  player.finishStream();
  expect(enqueue.mock.calls.map(([text]) => text)).toEqual([
    'Marca: Toyota.',
    'Modelo: Corolla con motor 1.8.',
    'La cuota es 3 millones 498 mil 842 pesos.',
  ]);
});

it('reports failed synthesis so the live session can resume listening', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(chatApi, 'synthesizeSpeech').mockRejectedValue(new Error('offline'));
  const onError = vi.fn();
  player.startStream({ onError });
  player.feedChunk('Respuesta. ');
  player.finishStream();
  await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
  expect(player.isProcessingQueue).toBe(false);
});

it('ignores audio from an interrupted stream without resetting the new queue', async () => {
  let resolveOld;
  const oldAudio = new Promise(resolve => { resolveOld = resolve; });
  const newAudio = new Promise(() => {});
  vi.spyOn(chatApi, 'synthesizeSpeech').mockReturnValueOnce(oldAudio).mockReturnValueOnce(newAudio);
  vi.spyOn(player, 'playAudioItem').mockResolvedValue();
  player.startStream();
  player.feedChunk('Primera respuesta. ');
  player.startStream();
  player.feedChunk('Nueva respuesta. ');
  resolveOld(new ArrayBuffer(1));
  await oldAudio;
  await Promise.resolve();
  await Promise.resolve();
  expect(player.playAudioItem).not.toHaveBeenCalled();
  expect(player.isProcessingQueue).toBe(true);
});

it('settles interrupted HTML Audio playback and revokes its URL exactly once', async () => {
  vi.spyOn(player, 'getAudioContext').mockReturnValue(null);
  const revoke = vi.fn();
  const OriginalURL = URL;
  vi.stubGlobal('URL', class extends OriginalURL {
    static createObjectURL = () => 'blob:audio-test';
    static revokeObjectURL = revoke;
  });
  let audio;
  vi.stubGlobal('Audio', class {
    constructor(url) { this.src = url; audio = this; }
    play() { return Promise.resolve(); }
    pause = vi.fn();
  });
  player.startStream();
  const pending = player.playAudioItem(new ArrayBuffer(10));
  const onEnded = audio.onended;
  player.stop();
  await expect(pending).resolves.toBeUndefined();
  expect(audio.pause).toHaveBeenCalledOnce();
  expect(audio.onended).toBeNull();
  expect(revoke).toHaveBeenCalledExactlyOnceWith('blob:audio-test');
  onEnded();
  player.stop();
  expect(revoke).toHaveBeenCalledOnce();
});
