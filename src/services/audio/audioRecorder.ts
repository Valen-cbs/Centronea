import { readAudioError } from './audioError.js';
import { captureDictationPreview } from './dictationPcm.js';

/**
 * AudioRecorder - Servicio de Captura de Audio de Hardware (GRASP / SRP).
 * 
 * Responsabilidad Única:
 * Gestionar exclusivamente el ciclo de vida del hardware del micrófono y la grabación
 * en streaming con MediaRecorder, devolviendo un Blob binario estandarizado.
 * Totalmente desacoplado de React, APIs de red y modelos de IA.
 */
export interface AudioCapture {
  start(): Promise<MediaStream | null>;
  stop(): Promise<Blob>;
  cancel(): void;
  releaseHardware(force?: boolean): void;
  isRecording(): boolean;
  readPreview?(): Blob | null;
}

export class AudioRecorder implements AudioCapture {
  constructor(private readonly capturePreview = false) {}

  private preview: ReturnType<typeof captureDictationPreview> = null;
  stream: MediaStream | null = null;
  mediaRecorder: MediaRecorder | null = null;
  chunks: Blob[] = [];
  mimeType = '';
  generation = 0;
  finishStop: ((discard?: boolean) => void) | null = null;
  stopPromise: Promise<Blob> | null = null;
  isSharedStream = false;

  /**
   * Verifica si el navegador actual tiene soporte para capturar audio.
   * @returns {boolean}
   */
  static isSupported() {
    if (typeof window === 'undefined') return false;
    const hasMedia = Boolean(
      navigator.mediaDevices?.getUserMedia ||
      navigator.getUserMedia ||
      navigator.webkitGetUserMedia ||
      navigator.mozGetUserMedia
    );
    const hasRecorder = typeof window.MediaRecorder !== 'undefined';
    return hasMedia && hasRecorder;
  }

  /**
   * Detecta el mejor formato de audio soportado por el navegador.
   * @returns {string}
   */
  static getSupportedMimeType() {
    if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
      return '';
    }
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4', // Primario en iOS Safari
      'audio/ogg;codecs=opus',
      'audio/wav',
    ];

    for (const candidate of candidates) {
      if (MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    }
    return '';
  }

  /**
   * Solicita permiso al usuario y comienza la captura de audio (o reutiliza un MediaStream existente).
   * @param {MediaStream} [existingStream]
   * @returns {Promise<MediaStream>}
   */
  async start(existingStream: MediaStream | null = null) {
    if (this.isRecording()) {
      return this.stream;
    }
    this.finishStop?.(true);
    const generation = ++this.generation;

    if (typeof window !== 'undefined' && !window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      throw new Error('El micrófono requiere conexión segura (HTTPS).');
    }

    const legacyGetUserMedia = navigator.getUserMedia || navigator.webkitGetUserMedia;
    const getUserMediaFn: ((constraints: MediaStreamConstraints) => Promise<MediaStream>) | null = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices)
      || (legacyGetUserMedia ? (constraints) => new Promise((res, rej) => legacyGetUserMedia.call(navigator, constraints, res, rej)) : null);

    if (!existingStream?.active && !getUserMediaFn) {
      throw new Error('Tu navegador no soporta captura de micrófono.');
    }

    this.chunks = [];
    this.mimeType = AudioRecorder.getSupportedMimeType();

    if (existingStream && existingStream.active) {
      this.stream = existingStream;
      this.isSharedStream = true;
    } else {
      this.isSharedStream = false;
      try {
        if (!getUserMediaFn) throw new Error('Tu navegador no soporta captura de micrófono.');
        const stream = await getUserMediaFn({ audio: true });
        if (generation !== this.generation) {
          stream.getTracks().forEach(track => track.stop());
          throw new DOMException('Grabación cancelada.', 'AbortError');
        }
        this.stream = stream;
      } catch (err) {
        const { name: errName, message } = readAudioError(err);
        if (errName === 'AbortError') throw err;
        const errMsg = message.toLowerCase();

        if (errMsg.includes('permissions policy') || errMsg.includes('feature policy')) {
          throw new Error('El servidor tiene bloqueado el micrófono mediante Permissions-Policy.');
        }
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          throw new Error('El micrófono está bloqueado en tu navegador para este sitio.');
        }
        if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          throw new Error('No se encontró ningún micrófono conectado en tu dispositivo.');
        }
        throw new Error('No se pudo acceder al micrófono: ' + (message || errName));
      }
    }

    try {
      const options = this.mimeType ? { mimeType: this.mimeType } : undefined;
      if (!this.stream) throw new Error('El micrófono no entregó un flujo de audio.');
      this.mediaRecorder = new MediaRecorder(this.stream, options);
      this.mimeType = this.mediaRecorder.mimeType || this.mimeType;

      this.mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.chunks.push(event.data);
        }
      };

      this.mediaRecorder.start(250); // Recolectar chunks cada 250ms
      if (this.capturePreview) {
        try { this.preview = captureDictationPreview(this.stream); } catch { /* Mantener la captura en MediaRecorder. */ }
      }
      return this.stream;
    } catch (recorderErr) {
      this.releaseHardware();
      throw new Error('No se pudo inicializar la grabación de audio: ' + readAudioError(recorderErr).message);
    }
  }

  /**
   * Detiene la grabación y devuelve el audio grabado como Blob.
   * @returns {Promise<Blob>}
   */
  async stop(): Promise<Blob> {
    if (this.finishStop && this.stopPromise) return this.stopPromise;
    this.stopPromise = new Promise<Blob>((resolve) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        this.releaseHardware();
        resolve(new Blob([], { type: this.mimeType || 'audio/webm' }));
        return;
      }

      const recorder = this.mediaRecorder;
      const chunks = this.chunks;
      const mimeType = this.mimeType || 'audio/webm';
      let finished = false;
      const watchdog: { id?: ReturnType<typeof setTimeout> } = {};
      const finish = (discard = false) => {
        if (finished) return;
        finished = true;
        if (watchdog.id) clearTimeout(watchdog.id);
        recorder.onstop = null;
        recorder.ondataavailable = null;
        if (this.mediaRecorder === recorder) this.releaseHardware();
        if (this.finishStop === finish) this.finishStop = null;
        resolve(new Blob(discard ? [] : chunks, { type: mimeType }));
      };
      this.finishStop = finish;
      recorder.onstop = () => finish();

      // Red de seguridad: si el navegador nunca emite onstop, la promesa se
      // resolvía jamás y la interfaz quedaba en "Transcribiendo audio…".
      watchdog.id = setTimeout(() => {
        try { recorder.stop(); } catch { /* Ya detenido. */ }
        finish();
      }, 1500);

      try {
        recorder.stop();
      } catch {
        finish();
      }
    });
    return this.stopPromise;
  }

  /**
   * Cancela la grabación actual y descarta los datos sin devolverlos.
   */
  cancel() {
    if (this.mediaRecorder) {
      this.mediaRecorder.ondataavailable = null;
      this.mediaRecorder.onstop = null;
      if (this.mediaRecorder.state !== 'inactive') {
        try {
          this.mediaRecorder.stop();
        } catch {}
      }
    }
    this.chunks = [];
    this.releaseHardware(true);
    this.finishStop?.(true);
  }

  /**
   * Libera las pistas del hardware para apagar el indicador de grabación del navegador.
   * @param {boolean} [force=false] Si es true, detiene las pistas incluso en streams compartidos.
   */
  releaseHardware(force = false) {
    this.preview?.close();
    this.preview = null;
    this.generation += 1;
    if (this.stream && (!this.isSharedStream || force)) {
      try {
        this.stream.getTracks().forEach((track) => {
          try {
            track.enabled = false;
            track.stop();
          } catch (_) {}
        });
      } catch {}
    }
    this.stream = null;
    this.mediaRecorder = null;
    this.isSharedStream = false;
  }

  /**
   * Indica si la grabación está actualmente activa.
   * @returns {boolean}
   */
  isRecording() {
    return Boolean(this.mediaRecorder && this.mediaRecorder.state === 'recording');
  }

  /** Mantener la cabecera y los fragmentos del mismo archivo de audio. */
  readPreview() {
    if (!this.isRecording()) return null;
    return this.preview?.read() ?? (this.chunks.length ? new Blob(this.chunks, { type: this.getMimeType() }) : null);
  }

  /**
   * Obtiene el tipo MIME en uso.
   * @returns {string}
   */
  getMimeType() {
    return this.mimeType || 'audio/webm';
  }
}
