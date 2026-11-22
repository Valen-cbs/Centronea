import { afterEach, expect, it, vi } from 'vitest';
import { AudioRecorder } from '../../src/services/audio/audioRecorder.js';

afterEach(() => vi.unstubAllGlobals());

type TestStream = { getTracks: () => { stop: () => void }[] };

function browser(getUserMedia: () => Promise<TestStream>) {
  const recorders: Recorder[] = [];
  class Recorder {
    static isTypeSupported() { return true; }
    state = 'inactive';
    ondataavailable?: (event: Pick<BlobEvent, 'data'>) => void;
    onstop?: () => void;
    constructor() { recorders.push(this); }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; }
  }
  vi.stubGlobal('window', { isSecureContext: true, MediaRecorder: Recorder });
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.stubGlobal('MediaRecorder', Recorder);
  return recorders;
}

it('releases permission granted after cancellation without reviving the recorder', async () => {
  let grant: ((stream: TestStream) => void) | undefined;
  const instances = browser(() => new Promise(resolve => { grant = resolve; }));
  const track = { stop: vi.fn() };
  const recorder = new AudioRecorder();
  const pending = recorder.start();
  recorder.cancel();
  if (!grant) throw new Error('El permiso del micrófono debe quedar pendiente');
  grant({ getTracks: () => [track] });
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(track.stop).toHaveBeenCalledOnce();
  expect(instances).toHaveLength(0);
  expect(recorder.isRecording()).toBe(false);
});

it('settles stop with the captured audio even if the browser never emits onstop', async () => {
  vi.useFakeTimers();
  const instances = browser(vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }));
  const recorder = new AudioRecorder();
  await recorder.start();
  const onData = instances[0].ondataavailable;
  if (!onData) throw new Error('La grabadora debe escuchar bloques de audio');
  onData({ data: new Blob(['audio capturado']) });
  const pending = recorder.stop();
  await vi.advanceTimersByTimeAsync(1600);
  const blob = await pending;
  expect(blob.size).toBeGreaterThan(0);
  expect(recorder.isRecording()).toBe(false);
  vi.useRealTimers();
});

it('settles a pending stop when cancelled and does not stop hardware from the next session', async () => {
  const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }];
  const getUserMedia = vi.fn().mockResolvedValueOnce({ getTracks: () => [tracks[0]] })
    .mockResolvedValueOnce({ getTracks: () => [tracks[1]] });
  const instances = browser(getUserMedia);
  const recorder = new AudioRecorder();
  await recorder.start();
  const pending = recorder.stop();
  const delayedStop = instances[0].onstop;
  if (!delayedStop) throw new Error('La grabadora debe escuchar el fin de la captura');
  recorder.cancel();
  expect((await pending).size).toBe(0);
  await recorder.start();
  delayedStop();
  expect(recorder.isRecording()).toBe(true);
  expect(tracks[0].stop).toHaveBeenCalledOnce();
  expect(tracks[1].stop).not.toHaveBeenCalled();
  recorder.cancel();
});
