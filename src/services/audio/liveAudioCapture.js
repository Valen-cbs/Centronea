import { AudioRecorder } from './audioRecorder.js';
import { VoiceActivityDetector } from './voiceActivityDetector.js';

/** Propietario del hardware de una sesión. Una adquisición tardía no revive una sesión cerrada. */
export class LiveAudioCapture {
  constructor({ getUserMedia = constraints => navigator.mediaDevices.getUserMedia(constraints),
    recorder = new AudioRecorder(), detector = new VoiceActivityDetector() } = {}) {
    this.getUserMedia = getUserMedia;
    this.recorder = recorder;
    this.detector = detector;
    this.recognition = null;
    this.stream = null;
    this.generation = 0;
  }
  async acquire() {
    const generation = this.generation;
    if (this.stream?.getAudioTracks().every(track => track.readyState === 'ended')) this.stream = null;
    if (!this.stream) {
      const stream = await this.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (generation !== this.generation) {
        stream.getTracks().forEach(track => track.stop());
        return null;
      }
      // Una adquisición concurrente no deja un segundo micrófono abierto.
      if (this.stream) stream.getTracks().forEach(track => track.stop());
      else this.stream = stream;
    }
    this.stream.getTracks().forEach(track => { track.enabled = true; });
    return this.stream;
  }
  pause() {
    this.generation += 1;
    this.detector.stop();
    this.recognition?.abortListening();
    this.recognition = null;
    this.stream?.getTracks().forEach(track => { track.enabled = false; });
  }
  dispose() {
    this.pause();
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
    this.recorder.cancel();
  }
}
