/**
 * neuralSpeechPlayer.js
 * Reproductor de voz neural de ultra-baja latencia para CentroAI.
 * 
 * Arquitectura de Rendimiento:
 * 1. Pipelining de Audio por Oraciones (Streaming Chunks):
 *    Apenas el LLM genera la primera oración (~250ms), se sintetiza en paralelo
 *    y comienza a sonar inmediatamente (~450ms TTFA total), sin esperar a que el
 *    modelo termine de generar todo el párrafo.
 * 2. Prefetch y Buffering Asíncrono en Web Audio API:
 *    Mientras suena la oración actual, las siguientes oraciones ya están siendo
 *    descargadas y decodificadas a PCM AudioBuffers en segundo plano (0ms gap).
 * 3. Analizador de Frecuencia Real para el Orbe:
 *    Se conecta al nodo AnalyserNode de Web Audio para alimentar las pulsaciones
 *    holográficas del orbe neuronal a 30fps sin sobrecargar la CPU.
 * 4. Interrupción Instantánea (Barge-in):
 *    Corta instantáneamente la reproducción, aborta peticiones de red en curso
 *    y vacía la cola de audio ante cualquier gesto o voz del usuario.
 */

import { cleanTextForSpeech } from '../../../shared/speechCleaner.js';
import { chatApi } from '../../lib/apiClient.js';

class NeuralSpeechPlayer {
  constructor() {
    this.audioCtx = null;
    this.analyser = null;
    this.currentSource = null;
    this.currentAudioEl = null;
    this.finishCurrentItem = null;
    this.abortController = null;
    this.isPlaying = false;
    this.rafId = null;
    this.volumeListeners = new Set();

    // Estado del pipeline de streaming por oraciones
    this.streamActive = false;
    this.currentVoice = 'es-AR-TomasNeural';
    this.pendingText = '';
    this.audioQueue = []; // [{ text, audioPromise }]
    this.isProcessingQueue = false;
    this.hasStarted = false;
    this.streamCallbacks = { onStart: null, onEnd: null, onError: null };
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
   * Inicia un nuevo flujo de respuesta de audio continuo en streaming.
   * @param {Object} options
   * @param {string} [options.voice='es-AR-TomasNeural']
   * @param {() => void} [options.onStart]
   * @param {() => void} [options.onEnd]
   * @param {(err: Error) => void} [options.onError]
   */
  startStream({ voice = 'es-AR-TomasNeural', onStart, onEnd, onError } = {}) {
    this.stop();

    this.streamActive = true;
    this.currentVoice = voice;
    this.pendingText = '';
    this.audioQueue = [];
    this.isProcessingQueue = false;
    this.hasStarted = false;
    this.streamCallbacks = { onStart, onEnd, onError };
    this.abortController = new AbortController();
  }

  /**
   * Recibe un fragmento de texto parcial emitido por el streaming del LLM.
   * Si detecta el cierre de una oración completa (. ! ? \n), la envía de inmediato al prefetch de audio.
   * @param {string} chunk
   */
  feedChunk(chunk) {
    if (!this.streamActive || typeof chunk !== 'string') return;

    this.pendingText += chunk;

    // Delimitador de oraciones: punto, signo de exclamación o interrogación seguido de espacio, salto o fin
    // Los dos puntos introducen datos, no cierran una oración: 'Marca: Toyota'.
    // Esperar el espacio tras el punto también preserva números partidos entre chunks.
    const sentenceRegex = /([.!?]+\s+|(?:\n\n+))/;
    let match = this.pendingText.match(sentenceRegex);

    while (match) {
      const splitIndex = match.index + match[0].length;
      const candidate = this.pendingText.slice(0, splitIndex);
      this.pendingText = this.pendingText.slice(splitIndex);

      const cleaned = cleanTextForSpeech(candidate);
      if (cleaned && cleaned.length >= 3) {
        this.enqueueSentence(cleaned);
      }

      match = this.pendingText.match(sentenceRegex);
    }

    // Cláusula de seguridad: Si una oración es muy larga (>140 caracteres) y tiene coma,
    // se divide para empezar a sintetizar la primera parte y reducir aún más el TTFA sin quebrar oraciones cortas
    if (this.pendingText.length > 140) {
      const commaIdx = this.pendingText.indexOf(', ');
      if (commaIdx > 45) {
        const clause = this.pendingText.slice(0, commaIdx + 1);
        this.pendingText = this.pendingText.slice(commaIdx + 2);
        const cleaned = cleanTextForSpeech(clause);
        if (cleaned && cleaned.length >= 3) {
          this.enqueueSentence(cleaned);
        }
      }
    }
  }

  /**
   * Indica que el LLM terminó de emitir texto.
   * Envía a sintetizar cualquier texto restante en el buffer.
   */
  finishStream() {
    if (!this.streamActive) return;
    this.streamActive = false;

    if (this.pendingText.trim()) {
      const cleaned = cleanTextForSpeech(this.pendingText);
      this.pendingText = '';
      if (cleaned && cleaned.length >= 2) {
        this.enqueueSentence(cleaned);
      }
    }

    // Si no hubo texto que encolar y nada está reproduciéndose, finalizar
    if (this.audioQueue.length === 0 && !this.isPlaying && !this.isProcessingQueue) {
      this.streamCallbacks.onEnd?.();
    }
  }

  /**
   * Encola una oración para pre-descarga inmediata y posterior reproducción secuencial.
   * @param {string} sentence
   */
  enqueueSentence(sentence) {
    const signal = this.abortController?.signal;
    if (!signal || signal.aborted) return;

    // Disparar inmediatamente la petición a /api/tts (GET con cache Edge en Vercel)
    const audioPromise = (async () => {
      try {
        const arrayBuffer = await chatApi.synthesizeSpeech({
          text: sentence,
          voice: this.currentVoice,
          signal,
        });
        if (signal.aborted) return null;

        const ctx = this.getAudioContext();
        if (ctx) {
          // Decodificación directa a AudioBuffer en segundo plano
          return await ctx.decodeAudioData(arrayBuffer);
        }
        return arrayBuffer;
      } catch (err) {
        if (signal.aborted) return null;
        console.warn('[NeuralSpeechPlayer] Fallo sintetizando oración parcial:', err);
        return null;
      }
    })();

    this.audioQueue.push({
      text: sentence,
      audioPromise,
    });

    // Iniciar procesamiento de cola si no estaba corriendo
    if (!this.isProcessingQueue) {
      this.processQueue();
    }
  }

  /**
   * Bucle secuencial de consumo de la cola de audio con cero silencios entre oraciones.
   */
  async processQueue() {
    if (this.isProcessingQueue) return;
    this.isProcessingQueue = true;
    const signal = this.abortController?.signal;

    while (this.audioQueue.length > 0) {
      if (signal?.aborted) return;

      const item = this.audioQueue.shift();
      if (!item) break;

      try {
        const audioData = await item.audioPromise;
        if (signal?.aborted) return;
        if (!audioData) continue;

        await this.playAudioItem(audioData);
        if (signal?.aborted) return;
      } catch (err) {
        console.warn('[NeuralSpeechPlayer] Error en reproducción de fragmento:', err);
      }
    }

    this.isProcessingQueue = false;
    this.isPlaying = false;

    // Si el streaming del LLM terminó y ya no quedan oraciones en cola (y no fue abortado)
    if (!this.streamActive && this.audioQueue.length === 0 && !signal?.aborted) {
      const { onEnd, onError } = this.streamCallbacks;
      this.streamCallbacks = { onStart: null, onEnd: null, onError: null };
      if (this.hasStarted) onEnd?.();
      else onError?.(new Error('No se pudo sintetizar la respuesta.'));
    }
  }

  /**
   * Reproduce un AudioBuffer o buffer crudo conectándolo al AnalyserNode
   * @param {AudioBuffer | ArrayBuffer} audioData
   * @returns {Promise<void>}
   */
  playAudioItem(audioData) {
    return new Promise((resolve) => {
      const signal = this.abortController?.signal;
      if (signal?.aborted) {
        this.isPlaying = false;
        resolve();
        return;
      }

      const ctx = this.getAudioContext();

      if (ctx && audioData instanceof AudioBuffer) {
        const source = ctx.createBufferSource();
        source.buffer = audioData;

        if (!this.analyser) {
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.8;
          analyser.connect(ctx.destination);
          this.analyser = analyser;
        }

        source.connect(this.analyser);
        this.currentSource = source;
        this.isPlaying = true;

        let resolved = false;
        const finishCurrentItem = () => {
          if (resolved) return;
          resolved = true;
          clearTimeout(safetyTimeout);
          if (this.finishCurrentItem === finishCurrentItem) this.finishCurrentItem = null;
          if (this.currentSource === source) {
            this.currentSource = null;
            this.isPlaying = false;
          }
          resolve();
        };

        let safetyTimeout;
        source.onended = finishCurrentItem;
        this.finishCurrentItem = finishCurrentItem;

        // Timer de seguridad: garantiza resolución ante cualquier eventualidad del navegador
        const safetyTimeoutMs = Math.max(400, Math.ceil((audioData.duration || 1) * 1000) + 250);
        safetyTimeout = setTimeout(finishCurrentItem, safetyTimeoutMs);

        if (!this.hasStarted) {
          this.hasStarted = true;
          this.streamCallbacks.onStart?.();
        }
        if (signal?.aborted) return;
        this.startVisualizer();
        source.start(0);
      } else {
        // Fallback HTML5 Audio si Web Audio está bloqueado
        try {
          const blob = new Blob([/** @type {ArrayBuffer} */ (audioData)], { type: 'audio/mpeg' });
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          this.currentAudioEl = audio;
          this.isPlaying = true;

          let resolved = false;
          const finishFallback = () => {
            if (resolved) return;
            resolved = true;
            URL.revokeObjectURL(url);
            audio.onended = null;
            audio.onerror = null;
            if (this.finishCurrentItem === finishFallback) this.finishCurrentItem = null;
            if (this.currentAudioEl === audio) {
              this.currentAudioEl = null;
              this.isPlaying = false;
            }
            resolve();
          };

          audio.onended = finishFallback;
          audio.onerror = finishFallback;
          this.finishCurrentItem = finishFallback;

          if (!this.hasStarted) {
            this.hasStarted = true;
            this.streamCallbacks.onStart?.();
          }
          if (signal?.aborted) return;
          audio.play().catch(() => finishFallback());
        } catch {
          this.isPlaying = false;
          resolve();
        }
      }
    });
  }

  /**
   * Bucle reactivo de análisis de frecuencia para el visualizador del Orbe
   */
  startVisualizer() {
    if (this.rafId || !this.analyser) return;

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    let smoothedVol = 0;
    let lastEmit = 0;

    const checkLevel = (time) => {
      if (!this.isPlaying || !this.analyser) {
        this.emitVolume(0);
        return;
      }

      this.analyser.getByteFrequencyData(dataArray);

      let sum = 0;
      for (let i = 0; i < dataArray.length; i++) {
        sum += dataArray[i];
      }
      const avg = sum / dataArray.length;
      const normalized = Math.min(1, avg / 75);

      smoothedVol = smoothedVol * 0.65 + normalized * 0.35;

      if (time - lastEmit > 33) {
        lastEmit = time;
        this.emitVolume(Number(smoothedVol.toFixed(2)));
      }

      this.rafId = requestAnimationFrame(checkLevel);
    };

    this.rafId = requestAnimationFrame(checkLevel);
  }

  /**
   * Reproduce un texto completo mediante pipeline de oraciones (retrocompatibilidad).
   * @param {string} text - Texto a hablar
   * @param {Object} options
   */
  async play(text, options = {}) {
    this.startStream(options);
    this.feedChunk(text);
    this.finishStream();
  }

  /**
   * Detiene inmediatamente la reproducción, aborta peticiones de red y limpia la cola (Barge-in instantáneo).
   */
  stop() {
    this.streamActive = false;
    this.pendingText = '';
    this.audioQueue = [];
    this.isProcessingQueue = false;
    this.hasStarted = false;
    this.streamCallbacks = { onStart: null, onEnd: null, onError: null };

    if (this.abortController) {
      try { this.abortController.abort(); } catch (_) {}
      this.abortController = null;
    }

    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (this.currentSource) {
      try {
        this.currentSource.onended = null;
        this.currentSource.stop();
        this.currentSource.disconnect();
      } catch (_) {}
      this.currentSource = null;
    }

    if (this.currentAudioEl) {
      try {
        this.currentAudioEl.onended = null;
        this.currentAudioEl.onerror = null;
        this.currentAudioEl.pause();
        this.currentAudioEl.currentTime = 0;
        this.currentAudioEl.src = '';
      } catch (_) {}
      this.currentAudioEl = null;
    }
    this.finishCurrentItem?.();

    this.isPlaying = false;
    this.emitVolume(0);
  }
}

export const neuralSpeechPlayer = new NeuralSpeechPlayer();
