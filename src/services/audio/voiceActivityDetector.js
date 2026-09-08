/**
 * voiceActivityDetector.js
 * Detector de Actividad de Voz (VAD) y Analizador de Volumen en tiempo real.
 * 
 * Principios Arquitectónicos:
 * - SOLID: Single Responsibility Principle (SRP) - Responsable exclusivamente de la señal de audio y detección de silencio.
 * - GRASP: Pure Fabrication & High Cohesion - Aísla los algoritmos de transformada de Fourier y Noise Floor de la UI.
 */
export class VoiceActivityDetector {
  constructor() {
    this.audioCtx = null;
    this.source = null;
    this.analyser = null;
    this.rafId = null;
    this.isRunning = false;
  }

  /**
   * Inicia el análisis espectral en tiempo real del micrófono.
   * @param {Object} options
   * @param {MediaStream} options.stream
   * @param {AudioContext} [options.audioCtx]
   * @param {(volume: number) => void} [options.onVolume]
   * @param {() => void} [options.onSpeechStart]
   * @param {(transcript: string) => void} [options.onSilenceDetected]
   * @param {() => string} [options.getTranscript]
   */
  start({ stream, audioCtx, onVolume, onSpeechStart, onSilenceDetected, getTranscript }) {
    this.stop();
    if (!stream || typeof window === 'undefined') return;

    try {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtxClass) return;

      this.audioCtx = audioCtx || new AudioCtxClass();
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }

      const source = this.audioCtx.createMediaStreamSource(stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.7;
      source.connect(analyser);

      this.source = source;
      this.analyser = analyser;
      this.isRunning = true;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      let smoothed = 0;
      let lastTime = 0;

      // Seguimiento adaptativo del ruido ambiente (Noise Floor Tracker)
      let noiseFloor = 0.04;
      let calibrationFrames = 0;
      let speechStartTime = 0;
      let lastVoiceDetectedTime = 0;
      let isVoiceActive = false;

      const loop = (timestamp) => {
        if (!this.isRunning || !this.analyser) return;

        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(1, avg / 45);

        // Suavizado para reactividad visual estable
        smoothed = smoothed * 0.7 + normalized * 0.3;

        // Calibración continua del piso de ruido ambiente
        if (calibrationFrames < 25) {
          calibrationFrames++;
          noiseFloor = Math.min(0.20, Math.max(0.02, noiseFloor * 0.7 + normalized * 0.3));
        } else if (!isVoiceActive && smoothed < noiseFloor + 0.05) {
          noiseFloor = Math.min(0.20, Math.max(0.02, noiseFloor * 0.995 + normalized * 0.005));
        }

        const voiceThreshold = Math.max(0.12, noiseFloor + 0.07);
        const silenceThreshold = Math.max(0.05, noiseFloor + 0.035);
        const now = performance.now();

        // Detección de inicio de habla continua
        if (smoothed > voiceThreshold) {
          if (!isVoiceActive) {
            if (speechStartTime === 0) {
              speechStartTime = now;
            } else if (now - speechStartTime > 130) {
              isVoiceActive = true;
              onSpeechStart?.();
            }
          }
          lastVoiceDetectedTime = now;
        } else {
          if (!isVoiceActive && speechStartTime !== 0 && now - speechStartTime > 200) {
            speechStartTime = 0;
          }
        }

        // Detección de silencio prolongado post-articulación
        if (isVoiceActive && smoothed <= silenceThreshold && lastVoiceDetectedTime > 0) {
          const silenceDuration = now - lastVoiceDetectedTime;
          const totalSpeechDuration = now - speechStartTime;

          if (totalSpeechDuration > 300) {
            const transcript = getTranscript?.() || '';
            const requiredSilence = transcript && transcript.length > 2 ? 800 : 1000;

            if (silenceDuration >= requiredSilence) {
              isVoiceActive = false;
              speechStartTime = 0;
              lastVoiceDetectedTime = 0;
              this.stop();
              onSilenceDetected?.(transcript);
              return;
            }
          }
        }

        // Throttling a ~30fps para proteger los ciclos de render de React
        if (timestamp - lastTime > 33) {
          lastTime = timestamp;
          const rounded = Number(smoothed.toFixed(2));
          onVolume?.(rounded);
        }

        this.rafId = requestAnimationFrame(loop);
      };

      this.rafId = requestAnimationFrame(loop);
    } catch (err) {
      console.warn('[VoiceActivityDetector] Error inicializando análisis de audio:', err);
    }
  }

  /**
   * Detiene el bucle de análisis y desconecta los nodos de audio.
   */
  stop() {
    this.isRunning = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.source) {
      try {
        this.source.disconnect();
      } catch (_) {}
      this.source = null;
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch (_) {}
      this.analyser = null;
    }
  }
}
