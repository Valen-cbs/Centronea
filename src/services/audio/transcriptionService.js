/**
 * TranscriptionService - Servicio de Transcripción de Audio (SOLID: SRP, OCP, DIP / GRASP: Polimorfismo).
 * 
 * Principio Open/Closed (OCP):
 * Abierto a extensión mediante estrategias polimórficas (Remote AI, WebSpeech, Local Whisper, etc.)
 * y cerrado a modificación. Cualquier componente puede consumir transcripciones sin acoplarse
 * a la implementación concreta.
 */

/**
 * Convierte un Blob de audio a string Base64.
 * @param {Blob} blob
 * @returns {Promise<string>}
 */
export async function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = (reader.result || '').toString();
      const base64 = result.split(',')[1] || '';
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Estrategia de Transcripción Remota con IA (Gemini Flash vía API Serverless).
 */
export class RemoteAITranscriptionStrategy {
  constructor(options = {}) {
    this.endpoint = options.endpoint || '/api/transcribe';
    this.provider = options.provider || 'gemini';
  }

  /**
   * Transcribe un Blob de audio enviándolo a la API de Centronea.
   * @param {Blob} audioBlob
   * @param {Object} [options]
   * @returns {Promise<string>}
   */
  async transcribe(audioBlob, options = {}) {
    if (!audioBlob || audioBlob.size < 400) {
      return '';
    }

    const base64Audio = await blobToBase64(audioBlob);
    if (!base64Audio) return '';

    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio: base64Audio,
        mimeType: audioBlob.type || 'audio/webm',
        prompt: options.prompt,
        provider: this.provider,
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Error en transcripción (${response.status})`);
    }

    const data = await response.json();
    return (data.text || '').trim();
  }
}

/**
 * Estrategia de Reconocimiento de Voz Nativo del Navegador (Web Speech API).
 */
export class WebSpeechTranscriptionStrategy {
  constructor(options = {}) {
    this.lang = options.lang || 'es-AR';
    this.recognition = null;
  }

  static isSupported() {
    return typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  /**
   * Inicia el reconocimiento en vivo continuo con callbacks de eventos.
   * @param {Object} callbacks
   * @param {(text: string) => void} callbacks.onTranscript
   * @param {(error: any) => void} [callbacks.onError]
   */
  startListening({ onTranscript, onError }) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return null;

    try {
      const recognition = new SpeechRecognition();
      this.recognition = recognition;
      recognition.lang = this.lang;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      let finalTranscript = '';

      recognition.onresult = (event) => {
        let interimTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const res = event.results[i];
          if (res.isFinal) {
            finalTranscript += (finalTranscript ? ' ' : '') + res[0].transcript.trim();
          } else {
            interimTranscript += res[0].transcript;
          }
        }
        const speech = (finalTranscript + (interimTranscript ? ' ' + interimTranscript : '')).trim();
        if (speech) {
          onTranscript?.(speech);
        }
      };

      recognition.onerror = (event) => {
        onError?.(event);
      };

      recognition.start();
      return recognition;
    } catch (err) {
      onError?.(err);
      return null;
    }
  }

  stopListening() {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {}
      this.recognition = null;
    }
  }

  abortListening() {
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {}
      this.recognition = null;
    }
  }
}

/**
 * Estrategia Híbrida Inteligente (Composite / High Cohesion).
 * Combina dictado instantáneo en vivo (cuando el navegador lo soporta) con
 * el respaldo infalible de la IA de Gemini en el backend para precisión total.
 */
export class HybridTranscriptionStrategy {
  constructor(options = {}) {
    this.remoteStrategy = new RemoteAITranscriptionStrategy(options.remote);
    this.webSpeechStrategy = new WebSpeechTranscriptionStrategy(options.speech);
  }

  async transcribe(audioBlob, options = {}) {
    return await this.remoteStrategy.transcribe(audioBlob, options);
  }

  getWebSpeech() {
    return this.webSpeechStrategy;
  }
}

// Instancia singleton predeterminada
export const defaultTranscriptionService = new HybridTranscriptionStrategy();
export const remoteAITranscriptionService = new RemoteAITranscriptionStrategy();
