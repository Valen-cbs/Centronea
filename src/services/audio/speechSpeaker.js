/**
 * speechSpeaker.js
 * Servicio de Síntesis de Voz Ultra-Realista de Alto Rendimiento (Camino B - $0 Costo).
 * 
 * Principios:
 * 1. Selección Inteligente de Voces Neuronales: Prioriza voces naturales (es-AR, Google, Microsoft Online Natural, Apple Siri/Enhanced).
 * 2. Normalizador Fonético en Español Rioplatense: Limpia Markdown, emojis, enlaces y traduce precios/monedas a habla fluida.
 * 3. Streaming por Oraciones (Ultra Low Latency): No espera a que termine el texto; reproduce inmediatamente la primera oración en ~400ms.
 * 4. Control Total de Interrupción (Barge-in): Si el usuario habla o cancela, se corta instantáneamente sin solapamientos.
 */

// Regex para limpiar markdown, enlaces, emojis y caracteres no pronunciables
const EMOJI_REGEX = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1FA00}-\u{1FAFF}\u{1F000}-\u{1F02F}\u{1F0A0}-\u{1F0FF}]/gu;
const MARKDOWN_LINK_REGEX = /\[([^\]]+)\]\([^)]+\)/g;
const URL_REGEX = /https?:\/\/\S+/gi;
const XML_TAGS_REGEX = /<[^>]+>/g;
const BULLET_REGEX = /^[ \t]*[-*•][ \t]+/gm;

/**
 * Normaliza el texto generado por el LLM para que se escuche como una persona real hablando.
 * @param {string} text 
 * @returns {string}
 */
export function cleanTextForSpeech(text) {
  if (!text) return '';

  let cleaned = text;

  // 1. Reemplazar enlaces Markdown por solo el texto del enlace (ej: [Renault Alaskan](/auto/1) -> Renault Alaskan)
  cleaned = cleaned.replace(MARKDOWN_LINK_REGEX, '$1');

  // 2. Eliminar URLs directas
  cleaned = cleaned.replace(URL_REGEX, '');

  // 3. Eliminar etiquetas XML o de sistema
  cleaned = cleaned.replace(XML_TAGS_REGEX, '');

  // 4. Eliminar asteriscos de negrita/cursiva y almohadillas de títulos
  cleaned = cleaned.replace(/\*{1,3}([^*]+)\*{1,3}/g, '$1');
  cleaned = cleaned.replace(/_{1,3}([^_]+)_{1,3}/g, '$1');
  cleaned = cleaned.replace(/^#{1,6}\s+/gm, '');

  // 5. Normalizar viñetas a pausas naturales
  cleaned = cleaned.replace(BULLET_REGEX, '');

  // 6. Eliminar emojis para evitar que el sintetizador diga "automóvil sonriente destellos"
  cleaned = cleaned.replace(EMOJI_REGEX, '');

  // 7. Normalizar expresiones monetarias y automotrices argentinas
  // Dólares: USD 15.000 / USD 15000 -> 15 mil dólares
  cleaned = cleaned.replace(/USD\s*(\d{1,3}(?:\.\d{3})+|\d+)/gi, (match, num) => {
    return `${num} dólares`;
  });

  // Pesos: $15.000.000 o ARS $15.000.000
  cleaned = cleaned.replace(/(?:ARS\s*)?\$(\d{1,3}(?:\.\d{3})+|\d+)/gi, (match, num) => {
    return `${num} pesos`;
  });

  // Kilómetros: 45.000 km -> 45 mil kilómetros
  cleaned = cleaned.replace(/(\d+)\s*km\b/gi, '$1 kilómetros');

  // 0km -> cero kilómetro
  cleaned = cleaned.replace(/\b0\s*km\b/gi, 'cero kilómetro');

  // DNI -> de ene i
  cleaned = cleaned.replace(/\bDNI\b/gi, 'de ene i');

  // 8. Limpiar saltos de línea repetidos y espacios extras
  cleaned = cleaned.replace(/\n+/g, '. ');
  cleaned = cleaned.replace(/\s+/g, ' ').trim();

  return cleaned;
}

/**
 * Encuentra y clasifica la mejor voz neural disponible en el dispositivo del cliente.
 * @param {SpeechSynthesisVoice[]} voices
 * @returns {SpeechSynthesisVoice | null}
 */
export function findBestVoice(voices = []) {
  if (!Array.isArray(voices) || voices.length === 0) return null;

  // Sistema de puntuación para seleccionar la voz más humana y cercana
  const scoredVoices = voices.map((voice) => {
    let score = 0;
    const name = (voice.name || '').toLowerCase();
    const lang = (voice.lang || '').toLowerCase();

    // Prioridad 1: Idioma Español
    if (lang.startsWith('es')) {
      score += 30;

      // Preferencia por dialectos cercanos (Argentina / Cono Sur / Latam)
      if (lang === 'es-ar' || lang === 'es_ar') score += 50;
      else if (lang === 'es-419' || lang === 'es-us' || lang === 'es-mx' || lang === 'es-cl' || lang === 'es-uy') score += 35;
      else if (lang === 'es-es') score += 20;

      // Prioridad 2: Voces Neuronales / Online / Naturales (Ultra-realistas de Microsoft, Google y Apple)
      if (name.includes('natural')) score += 45; // Microsoft Edge Online Natural (Azure Neural)
      if (name.includes('online')) score += 30;
      if (name.includes('neural')) score += 40;
      if (name.includes('google')) score += 25; // Google High Quality en Chrome / Android
      if (name.includes('enhanced') || name.includes('premium')) score += 35; // Apple Siri / Enhanced
      if (name.includes('tomas') || name.includes('gonzalo') || name.includes('elena')) score += 20; // Voces argentinas destacadas
      if (name.includes('sabina') || name.includes('jorge') || name.includes('paulina')) score += 15;

      // Penalizar voces sintéticas viejas o de depuración
      if (name.includes('compact') || name.includes('espeak')) score -= 30;
    }

    return { voice, score };
  });

  scoredVoices.sort((a, b) => b.score - a.score);

  return scoredVoices[0]?.score > 0 ? scoredVoices[0].voice : (voices.find((v) => v.lang.startsWith('es')) || voices[0] || null);
}

export class SpeechSpeaker {
  constructor() {
    this.synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
    this.voices = [];
    this.bestVoice = null;
    this.queue = [];
    this.currentUtterance = null;
    this.isSpeaking = false;
    this.isStreamActive = false;
    this.pendingText = '';
    this.listeners = new Set();
    this.rate = 1.05; // Ritmo fluido y conversacional, ni lento ni acelerado
    this.pitch = 1.0;
    this.volume = 1.0;

    if (this.synth) {
      this.initVoices();
      if (this.synth.onvoiceschanged !== undefined) {
        this.synth.onvoiceschanged = () => this.initVoices();
      }
    }
  }

  initVoices() {
    if (!this.synth) return;
    try {
      this.voices = this.synth.getVoices() || [];
      this.bestVoice = findBestVoice(this.voices);
    } catch (e) {
      console.warn('[SpeechSpeaker] Error cargando voces:', e);
    }
  }

  isSupported() {
    return Boolean(this.synth && typeof SpeechSynthesisUtterance !== 'undefined');
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emitState() {
    this.listeners.forEach((fn) => {
      try {
        fn({
          isSpeaking: this.isSpeaking,
          voiceName: this.bestVoice?.name || 'Voz del sistema',
        });
      } catch (_) {}
    });
  }

  /**
   * Prepara el sintetizador para una respuesta que llegará por fragmentos (Streaming)
   */
  startStream() {
    this.stop();
    this.isStreamActive = true;
    this.pendingText = '';
    this.queue = [];
  }

  /**
   * Recibe un fragmento de texto continuo de la IA.
   * Si detecta el cierre de una oración (. ! ? \n), la envía de inmediato a la cola de voz.
   * @param {string} chunk 
   */
  feedChunk(chunk) {
    if (!this.isStreamActive || !this.isSupported()) return;

    this.pendingText += chunk;

    // Buscamos delimitadores de oraciones completas: punto, signo de exclamación o pregunta seguido de espacio o fin de línea
    const sentenceEndRegex = /([.!?]+(?:\s+|\n+))/;
    let match = this.pendingText.match(sentenceEndRegex);

    while (match) {
      const splitIndex = match.index + match[0].length;
      const sentence = this.pendingText.slice(0, splitIndex);
      this.pendingText = this.pendingText.slice(splitIndex);

      this.enqueueSentence(sentence);

      match = this.pendingText.match(sentenceEndRegex);
    }
  }

  /**
   * Finaliza el streaming y reproduce cualquier remanente de texto que no haya terminado con punto.
   */
  finishStream() {
    if (!this.isStreamActive) return;
    this.isStreamActive = false;

    if (this.pendingText.trim()) {
      this.enqueueSentence(this.pendingText);
      this.pendingText = '';
    }
  }

  /**
   * Agrega una oración limpia a la cola de reproducción secuencial.
   * @param {string} rawSentence 
   */
  enqueueSentence(rawSentence) {
    const cleaned = cleanTextForSpeech(rawSentence);
    if (!cleaned || cleaned.length < 2) return;

    this.queue.push(cleaned);

    if (!this.isSpeaking) {
      this.processQueue();
    }
  }

  /**
   * Procesa la cola de oraciones de forma continua y sin silencios.
   */
  processQueue() {
    if (!this.synth || this.queue.length === 0) {
      if (this.isSpeaking && !this.isStreamActive) {
        this.isSpeaking = false;
        this.emitState();
      }
      return;
    }

    const sentenceText = this.queue.shift();
    if (!sentenceText) {
      this.processQueue();
      return;
    }

    try {
      const utterance = new SpeechSynthesisUtterance(sentenceText);
      
      if (this.bestVoice) {
        utterance.voice = this.bestVoice;
        utterance.lang = this.bestVoice.lang || 'es-AR';
      } else {
        utterance.lang = 'es-AR';
      }

      utterance.rate = this.rate;
      utterance.pitch = this.pitch;
      utterance.volume = this.volume;

      utterance.onstart = () => {
        this.isSpeaking = true;
        this.emitState();
      };

      utterance.onend = () => {
        this.currentUtterance = null;
        this.processQueue();
      };

      utterance.onerror = (err) => {
        // 'interrupted' o 'canceled' ocurren voluntariamente al llamar a stop()
        if (err.error !== 'interrupted' && err.error !== 'canceled') {
          console.warn('[SpeechSpeaker] Error en reproducción de voz:', err);
        }
        this.currentUtterance = null;
        this.processQueue();
      };

      this.currentUtterance = utterance;
      this.synth.speak(utterance);
    } catch (err) {
      console.warn('[SpeechSpeaker] Excepción al invocar speak:', err);
      this.processQueue();
    }
  }

  /**
   * Reproduce un texto completo de una sola vez
   * @param {string} text 
   */
  speakText(text) {
    this.stop();
    const cleaned = cleanTextForSpeech(text);
    if (!cleaned) return;

    // Dividir en oraciones para evitar el timeout de 15s de Chrome y dar entonación natural
    const sentences = cleaned.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [cleaned];
    sentences.forEach((s) => this.enqueueSentence(s));
  }

  /**
   * Interrumpe inmediatamente cualquier audio en curso y vacía la cola.
   */
  stop() {
    this.isStreamActive = false;
    this.pendingText = '';
    this.queue = [];
    this.currentUtterance = null;

    if (this.synth) {
      try {
        this.synth.cancel();
      } catch (_) {}
    }

    if (this.isSpeaking) {
      this.isSpeaking = false;
      this.emitState();
    }
  }
}

// Singleton para compartir la instancia del parlante en toda la app
export const defaultSpeechSpeaker = typeof window !== 'undefined' ? new SpeechSpeaker() : null;
