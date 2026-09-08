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

// Regex para limpiar markdown, emojis y caracteres no pronunciables
const EMOJI_REGEX = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1FA00}-\u{1FAFF}\u{1F000}-\u{1F02F}\u{1F0A0}-\u{1F0FF}]/gu;
const URL_REGEX = /https?:\/\/\S+|whatsapp:\S+/gi;
const XML_TAGS_REGEX = /<[^>]+>/g;
const BULLET_REGEX = /^[ \t]*[-*•][ \t]+/gm;

// Regex para enlaces Markdown de interfaz de usuario / llamadas a la acción (ej: [Ver auto](/auto/1), [Hablar con Miguel](whatsapp:miguel))
const CTA_LINK_REGEX = /\[\s*(?:ver\s+auto|ver\s+el\s+auto|ver\s+veh[ií]culo|ver\s+ficha(?:\s+t[eé]cnica)?|ver\s+m[aá]s|ver\s+detalle|m[aá]s\s+info(?:rmaci[oó]n)?|click\s+ac[aá]|hac[eé]\s+clic[^\]]*|hablar\s+con\s+miguel[^\]]*|whatsapp[^\]]*|consultar\s+ac[aá]|ir\s+a\s+la\s+ficha|abrir\s+cat[aá]logo)\s*\]\([^)]*\)/gi;

// Regex para frases textuales residuales de botones de pantalla
const RESIDUAL_CTA_REGEX = /(?:[-–—|•/,\.]\s*)?\b(?:ver\s+el\s+auto|ver\s+auto|ver\s+veh[ií]culo|ver\s+ficha(?:\s+t[eé]cnica)?|ver\s+m[aá]s|ver\s+detalle|hac[eé]\s+clic\s+ac[aá]|hac[eé]\s+clic|click\s+ac[aá]|toc[aá]\s+el\s+bot[oó]n|toc[aá]\s+el\s+enlace|en\s+el\s+siguiente\s+link|abrir\s+enlace)\b\.?/gi;

function formatSpokenNumber(numStr) {
  const clean = String(numStr).replace(/\./g, '').replace(/,/g, '');
  const n = parseInt(clean, 10);
  if (isNaN(n)) return numStr;
  if (n >= 1000000) {
    const millions = Math.floor(n / 1000000);
    const remainder = n % 1000000;
    if (remainder === 0) {
      return `${millions} millones`;
    }
    const thousands = Math.round(remainder / 1000);
    if (thousands === 0) return `${millions} millones`;
    return `${millions} millones ${thousands} mil`;
  }
  if (n >= 1000) {
    const thousands = Math.floor(n / 1000);
    const remainder = n % 1000;
    if (remainder === 0) {
      return `${thousands} mil`;
    }
    return `${thousands} mil ${remainder}`;
  }
  return String(n);
}

/**
 * Normaliza el texto generado por el LLM para que se escuche como una persona real hablando.
 * Remueve artefactos visuales ("ver auto", botones, enlaces) y traduce precios/términos
 * a un dialecto rioplatense cálido, fluido y cercano.
 * @param {string} text 
 * @returns {string}
 */
export function cleanTextForSpeech(text) {
  if (!text) return '';

  let cleaned = text;

  // 1. Eliminar enlaces que sean botones o llamadas a la acción visuales ([Ver auto], [Hablar con Miguel], etc.)
  cleaned = cleaned.replace(CTA_LINK_REGEX, '');

  // 2. Extraer texto limpio de enlaces de autos (ej: [Toyota Yaris 2022](/auto/12) -> Toyota Yaris 2022)
  cleaned = cleaned.replace(/\[([^\]]+)\]\([^)]+\)/g, (_, linkText) => {
    const trimmed = linkText.replace(/\s*[-–—|•/]\s*(?:ver\s+auto|ver\s+el\s+auto|ver\s+ficha|ver\s+m[aá]s|ver\s+detalle|m[aá]s\s+info|click|hac[eé]\s+clic).*$/i, '').trim();
    if (/^(?:ver\s+auto|ver\s+veh[ií]culo|ver\s+ficha|ver\s+m[aá]s|ver\s+detalle|click|hac[eé]\s+clic|hablar|whatsapp)$/i.test(trimmed)) {
      return '';
    }
    return trimmed;
  });

  // 3. Eliminar frases residuales de botones de pantalla ("ver auto", "hacé clic", etc.)
  cleaned = cleaned.replace(RESIDUAL_CTA_REGEX, '');

  // 4. Eliminar URLs directas y etiquetas XML
  cleaned = cleaned.replace(URL_REGEX, '');
  cleaned = cleaned.replace(XML_TAGS_REGEX, '');

  // 5. Eliminar estilos de markdown (negritas, cursivas, títulos, viñetas)
  cleaned = cleaned.replace(/\*{1,3}([^*]+)\*{1,3}/g, '$1');
  cleaned = cleaned.replace(/_{1,3}([^_]+)_{1,3}/g, '$1');
  cleaned = cleaned.replace(/~{1,2}([^~]+)~{1,2}/g, '$1');
  cleaned = cleaned.replace(/^#{1,6}\s+/gm, '');
  cleaned = cleaned.replace(BULLET_REGEX, '');

  // 6. Eliminar emojis
  cleaned = cleaned.replace(EMOJI_REGEX, '');

  // 7. Normalizar barras y separadores de tabla para pausas naturales
  cleaned = cleaned.replace(/\s*\|\s*/g, ', ');
  cleaned = cleaned.replace(/\s*\/(\s*(?:ARS|USD|\$|\d))/gi, ' o $1');
  cleaned = cleaned.replace(/\s*\/\s*/g, ' o ');

  // 8. Normalización de precios y números a fonética rioplatense fluida
  cleaned = cleaned.replace(/(?:USD\s*|\bU\$D\s*)(\d{1,3}(?:\.\d{3})+|\d+)/gi, (_, num) => {
    return `${formatSpokenNumber(num)} dólares`;
  });
  cleaned = cleaned.replace(/(\d{1,3}(?:\.\d{3})+|\d+)\s*(?:USD|d[oó]lares\s*estadounidenses)\b/gi, (_, num) => {
    return `${formatSpokenNumber(num)} dólares`;
  });

  cleaned = cleaned.replace(/(?:ARS\s*)?\$(\d{1,3}(?:\.\d{3})+|\d+)/gi, (_, num) => {
    const spoken = formatSpokenNumber(num);
    return `${spoken}${spoken.endsWith('millones') ? ' de pesos' : ' pesos'}`;
  });
  cleaned = cleaned.replace(/(\d{1,3}(?:\.\d{3})+|\d+)\s*pesos\b/gi, (_, num) => {
    const spoken = formatSpokenNumber(num);
    return `${spoken}${spoken.endsWith('millones') ? ' de pesos' : ' pesos'}`;
  });

  // Kilómetros
  cleaned = cleaned.replace(/\b0\s*km\b/gi, 'cero kilómetro');
  cleaned = cleaned.replace(/(\d{1,3}(?:\.\d{3})+|\d+)\s*(?:km|kil[oó]metros)\b/gi, (_, num) => {
    return `${formatSpokenNumber(num)} kilómetros`;
  });

  // Términos y siglas automotrices argentinas
  cleaned = cleaned.replace(/\b4x4\b/gi, 'cuatro por cuatro');
  cleaned = cleaned.replace(/\b4x2\b/gi, 'cuatro por dos');
  cleaned = cleaned.replace(/\bDNI\b/gi, 'de ene i');
  cleaned = cleaned.replace(/\bGNC\b/gi, 'ge ene ce');
  cleaned = cleaned.replace(/\bTDI\b/gi, 'te de i');
  cleaned = cleaned.replace(/\bTSI\b/gi, 'te ese i');
  cleaned = cleaned.replace(/\bAT\b/g, 'automático');
  cleaned = cleaned.replace(/\bMT\b/g, 'manual');
  cleaned = cleaned.replace(/\bCV\b/g, 'caballos');
  cleaned = cleaned.replace(/\bHP\b/gi, 'caballos');
  cleaned = cleaned.replace(/\bc\/u\b/gi, 'cada uno');
  cleaned = cleaned.replace(/\bcdo\b/gi, 'de contado');

  // 9. Puntuación y espaciado natural
  cleaned = cleaned.replace(/[ \t]+/g, ' ');
  cleaned = cleaned.replace(/\s*,\s*,+/g, ',');
  cleaned = cleaned.replace(/\n+/g, '. ');
  cleaned = cleaned.replace(/\s*([.,?!])\s*/g, '$1 ');
  cleaned = cleaned.replace(/\s*[-–—]\s*$/g, '.');
  cleaned = cleaned.trim();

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
