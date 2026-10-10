/**
 * speechCleaner.js
 * Normalizador Fonético y Filtro de Artefactos Visuales para Síntesis de Voz (SOLID: SRP / GRASP: Information Expert).
 * 
 * Responsabilidad Única:
 * - Desinfectar texto generado por LLM eliminando enlaces, botones visuales ("ver auto") y sintaxis Markdown.
 * - Traducir monedas, números, distancias y siglas automotrices al dialecto oral rioplatense (humano, cálido y fluido).
 */

const EMOJI_REGEX = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1FA00}-\u{1FAFF}\u{1F000}-\u{1F02F}\u{1F0A0}-\u{1F0FF}]/gu;
const URL_REGEX = /https?:\/\/\S+|whatsapp:\S+/gi;
const XML_TAGS_REGEX = /<[^>]+>/g;
const BULLET_REGEX = /^[ \t]*[-*•][ \t]+/gm;

// Regex para enlaces Markdown de interfaz de usuario / llamadas a la acción (ej: [Ver auto](/auto/1), [Hablar con Miguel](whatsapp:miguel))
const CTA_LINK_REGEX = /\[\s*(?:ver\s+auto|ver\s+el\s+auto|ver\s+veh[ií]culo|ver\s+ficha(?:\s+t[eé]cnica)?|ver\s+m[aá]s|ver\s+detalle|m[aá]s\s+info(?:rmaci[oó]n)?|click\s+ac[aá]|hac[eé]\s+clic[^\]]*|hablar\s+con\s+miguel[^\]]*|whatsapp[^\]]*|consultar\s+ac[aá]|ir\s+a\s+la\s+ficha|abrir\s+cat[aá]logo)\s*\]\([^)]*\)/gi;

// Regex para frases textuales residuales de botones de pantalla
const RESIDUAL_CTA_REGEX = /(?:[-–—|•/,.]\s*)?\b(?:ver\s+el\s+auto|ver\s+auto|ver\s+veh[ií]culo|ver\s+ficha(?:\s+t[eé]cnica)?|ver\s+m[aá]s|ver\s+detalle|hac[eé]\s+clic\s+ac[aá]|hac[eé]\s+clic|click\s+ac[aá]|toc[aá]\s+el\s+bot[oó]n|toc[aá]\s+el\s+enlace|en\s+el\s+siguiente\s+link|abrir\s+enlace)\b\.?/gi;

export function formatSpokenNumber(numStr) {
  const clean = String(numStr).replace(/\./g, '').replace(/,/g, '');
  const n = parseInt(clean, 10);
  if (isNaN(n)) return numStr;
  if (n >= 1000000) {
    const millions = Math.floor(n / 1000000);
    const remainder = n % 1000000;
    if (remainder === 0) {
      return `${millions} millones`;
    }
    const thousands = Math.floor(remainder / 1000);
    const units = remainder % 1000;
    return [`${millions} millones`, thousands ? `${thousands} mil` : '', units ? String(units) : ''].filter(Boolean).join(' ');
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
 * Normaliza el texto para síntesis de voz en español rioplatense (humano, cálido y fluido).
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

  cleaned = cleaned.replace(/(?:ARS\s*)?\$\s*(\d{1,3}(?:\.\d{3})+|\d+)/gi, (_, num) => {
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
  // No introducir pausas dentro de decimales (motor 1.8) o importes.
  cleaned = cleaned.replace(/(?<!\d)[.,]|[.,](?!\d)|[?!]/g, '$& ');
  cleaned = cleaned.replace(/[ \t]+/g, ' ');
  cleaned = cleaned.replace(/\s*[-–—]\s*$/g, '.');
  cleaned = cleaned.trim();

  return cleaned;
}
