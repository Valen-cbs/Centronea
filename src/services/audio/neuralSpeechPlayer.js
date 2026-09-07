/**
 * neuralSpeechPlayer.js
 * Reproductor de voz neural de alta fidelidad para CentroAI.
 * 
 * Características:
 * - Reproduce audio MP3 neural generado por /api/tts (es-AR-TomasNeural - $0 costo).
 * - Utiliza Web Audio API con decodificación de bajo retraso y AnalyserNode para alimentar el visualizador del Orbe en tiempo real.
 * - Soporta corte instantáneo (barge-in / interrupción).
 * - Fallback automático a HTML5 Audio estándar si Web Audio no está disponible.
 */

import { cleanTextForSpeech } from './speechSpeaker.js';

class NeuralSpeechPlayer {
  constructor() {
    this.audioCtx = null;
    this.analyser = null;
    this.currentSource = null;
    this.currentAudioEl = null;
    this.abortController = null;
    this.isPlaying = false;
    this.rafId = null;
    this.volumeListeners = new Set();
  }

  getAudioContext() {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (AudioCtxClass) {
        this.audioCtx = new AudioCtxClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  /**
   * Suscribirse a los cambios de nivel de volumen de la voz en reproducción (0.0 a 1.0)
   */
  onVolume(callback) {
    this.volumeListeners.add(callback);
    return () => this.volumeListeners.delete(callback);
  }

  emitVolume(level) {
    this.volumeListeners.forEach((cb) => {
      try {
        cb(level);
      } catch (_) {}
    });
  }

  /**
   * Reproduce un texto utilizando el endpoint de voz neural (/api/tts).
   * @param {string} text - Texto a hablar
   * @param {Object} options
   * @param {string} [options.voice='es-AR-TomasNeural']
   * @param {() => void} [options.onStart]
   * @param {() => void} [options.onEnd]
   * @param {(err: Error) => void} [options.onError]
   */
  async play(text, { voice = 'es-AR-TomasNeural', onStart, onEnd, onError } = {}) {
    this.stop();

    const cleaned = cleanTextForSpeech(text);
    if (!cleaned) {
      onEnd?.();
      return;
    }

    this.abortController = new AbortController();
    const signal = this.abortController.signal;

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleaned, voice }),
        signal,
      });

      if (!res.ok) {
        throw new Error(`Error HTTP ${res.status} al sintetizar voz`);
      }

      const arrayBuffer = await res.arrayBuffer();
      if (signal.aborted) return;

      const ctx = this.getAudioContext();

      if (ctx) {
        // Reproducción mediante Web Audio API con AnalyserNode para el Orbe
        const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
        if (signal.aborted) return;

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.8;

        source.connect(analyser);
        analyser.connect(ctx.destination);

        this.currentSource = source;
        this.analyser = analyser;
        this.isPlaying = true;

        onStart?.();

        // Bucle de análisis de nivel de audio para el efecto visual del Orbe
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        let smoothedVol = 0;
        let lastEmit = 0;

        const checkLevel = (time) => {
          if (!this.isPlaying) return;
          analyser.getByteFrequencyData(dataArray);

          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const avg = sum / dataArray.length;
          const normalized = Math.min(1, avg / 75); // 0.0 a 1.0

          // Suavizado exponencial para evitar microcortes visuales
          smoothedVol = smoothedVol * 0.65 + normalized * 0.35;

          if (time - lastEmit > 33) {
            lastEmit = time;
            this.emitVolume(Number(smoothedVol.toFixed(2)));
          }

          this.rafId = requestAnimationFrame(checkLevel);
        };
        this.rafId = requestAnimationFrame(checkLevel);

        source.onended = () => {
          if (this.currentSource === source) {
            this.isPlaying = false;
            this.currentSource = null;
            if (this.rafId) {
              cancelAnimationFrame(this.rafId);
              this.rafId = null;
            }
            this.emitVolume(0);
            onEnd?.();
          }
        };

        source.start(0);
      } else {
        // Fallback HTML5 Audio
        const blob = new Blob([arrayBuffer], { type: 'audio/mpeg' });
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        this.currentAudioEl = audio;
        this.isPlaying = true;

        audio.onplay = () => {
          onStart?.();
        };

        audio.onended = () => {
          URL.revokeObjectURL(url);
          this.isPlaying = false;
          this.currentAudioEl = null;
          this.emitVolume(0);
          onEnd?.();
        };

        audio.onerror = (e) => {
          URL.revokeObjectURL(url);
          this.isPlaying = false;
          this.currentAudioEl = null;
          onError?.(e);
        };

        await audio.play();
      }
    } catch (err) {
      if (signal.aborted || err.name === 'AbortError') {
        return;
      }
      console.warn('[NeuralSpeechPlayer] Error en reproducción:', err);
      this.isPlaying = false;
      this.emitVolume(0);
      onError?.(err);
      onEnd?.();
    }
  }

  /**
   * Detiene inmediatamente la reproducción y cancela peticiones en curso.
   */
  stop() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (this.currentSource) {
      try {
        this.currentSource.stop();
        this.currentSource.disconnect();
      } catch (_) {}
      this.currentSource = null;
    }

    if (this.currentAudioEl) {
      try {
        this.currentAudioEl.pause();
        this.currentAudioEl.currentTime = 0;
      } catch (_) {}
      this.currentAudioEl = null;
    }

    this.isPlaying = false;
    this.emitVolume(0);
  }
}

export const neuralSpeechPlayer = new NeuralSpeechPlayer();
