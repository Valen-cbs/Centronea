/**
 * Extractor inteligente y conciso de contexto para WhatsApp comercial (Miguel Cabás).
 * Diseñado según SRP/GRASP: analiza el historial de conversación y genera
 * mensajes ultra-concisos (entre 90 y 130 caracteres) manteniendo el dialecto rioplatense.
 */

import { readCatalogSnapshot } from './catalogCache.js';

export const CHAT_STORAGE_KEY = 'centronea_chat_session_v1';
export const DEFAULT_MIGUEL_MESSAGE =
  'Hola Miguel, estuve consultando con CentroAI en la web de Centronea y me gustaría hacerte una consulta directa.';

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Ordenados por especificidad y longitud para evitar colisiones
const POPULAR_CAR_MODELS = [
  'corolla cross', 'gol trend', 'c4 cactus', 'c3 aircross',
  'corolla', 'hilux', 'etios', 'yaris', 'sw4', 'rav4',
  'cruze', 'onix', 'prisma', 'tracker', 's10', 'spin', 'celta', 'classic',
  'ranger', 'ecosport', 'focus', 'fiesta', 'ka', 'territory', 'kuga', 'maverick',
  'cronos', 'argo', 'toro', 'pulse', 'fastback', 'mobi', 'palio', 'siena', 'punto', 'uno', 'strada', 'fiorino',
  'sandero', 'stepway', 'duster', 'logan', 'kwid', 'oroch', 'kangoo', 'clio',
  'golf', 'polo', 'vento', 'bora', 'fox', 'suran', 'up', 'amarok', 'taos', 't-cross', 'nivus', 'tiguan', 'saveiro', 'gol',
  '208', '207', '206', '308', '408', '2008', '3008',
  'c3', 'c4', 'berlingo', 'aircross',
  'renegade', 'compass', 'commander',
  'frontier', 'kicks', 'versa', 'march', 'sentra',
  'civic', 'fit', 'hr-v', 'hrv', 'cr-v', 'crv', 'city',
];

/**
 * Lee los mensajes temporales guardados en sessionStorage.
 */
export function getChatSessionMessages() {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed
      .filter((m) => m && m.role && typeof m.content === 'string')
      .map((m, idx) => ({
        id: m.id || `session-msg-${idx}`,
        role: m.role,
        content: m.content,
      }));
  } catch {
    return null;
  }
}

/**
 * Guarda los mensajes temporales en sessionStorage con sus IDs intactos.
 */
export function saveChatSessionMessages(messages) {
  if (typeof window === 'undefined' || !window.sessionStorage || !Array.isArray(messages)) return;
  try {
    const clean = messages
      .filter((m) => m && m.role && m.content)
      .map((m, idx) => ({
        id: m.id || `session-msg-${idx}`,
        role: m.role,
        content: m.content,
      }));
    window.sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Si la cuota de sessionStorage está llena, se ignora silenciosamente
  }
}

/**
 * Limpia el log temporal de chat.
 */
export function clearChatSessionMessages() {
  if (typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    window.sessionStorage.removeItem(CHAT_STORAGE_KEY);
  } catch {
    // Ignorado
  }
}

/**
 * Limpia y capitaliza el nombre del modelo de auto detectado.
 */
function formatModelName(modelStr) {
  if (!modelStr) return '';
  return modelStr
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (/^\d+$/.test(word)) return word;
      if (/^[a-z]{1,2}\d+$/i.test(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Extrae menciones de un auto propio que el usuario desea dar en permuta.
 */
function extractUserTradeInCar(userTexts) {
  const combined = userTexts.join(' ').toLowerCase();

  // 1. Patrones explícitos de permuta: "permuta por un 208", "tengo un gol", "entregar mi focus", "mi 208"
  const tradeInPatterns = [
    /(?:permuta(?:r)?|entregar|tomo|toman|tomar|entregando|tengo)\s+(?:mi\s+|un\s+|una\s+)?([a-z0-9\s-]{2,20})/i,
    /(?:mi|un)\s+([a-z0-9\s-]{2,15})\s+(?:en\s+parte\s+de\s+pago|en\s+permuta|para\s+permutar)/i,
    /tengo\s+(?:un\s+|una\s+)([a-z0-9\s-]{2,15})/i,
  ];

  for (const pattern of tradeInPatterns) {
    const match = combined.match(pattern);
    if (match && match[1]) {
      const candidate = match[1].trim().toLowerCase();
      for (const model of POPULAR_CAR_MODELS) {
        if (candidate === model || candidate.startsWith(`${model} `) || candidate.endsWith(` ${model}`)) {
          return formatModelName(model);
        }
      }
      const firstWord = candidate.split(/\s+/)[0];
      if (POPULAR_CAR_MODELS.includes(firstWord)) {
        return formatModelName(firstWord);
      }
    }
  }

  // 2. Búsqueda si la palabra "permuta" o "parte de pago" está presente
  if (combined.includes('permuta') || combined.includes('parte de pago') || combined.includes('usado')) {
    for (const model of POPULAR_CAR_MODELS) {
      const regex = new RegExp(`\\b${escapeRegex(model)}\\b`, 'i');
      if (regex.test(combined)) {
        return formatModelName(model);
      }
    }
  }

  return null;
}

/**
 * Extrae el vehículo de catálogo sobre el que se conversó, excluyendo el de permuta.
 */
function extractTargetCatalogCar(messages, excludeCar = null) {
  const allTexts = messages.map((m) => m.content || '');
  const combined = allTexts.join(' ').toLowerCase();
  const excludeLower = excludeCar ? excludeCar.toLowerCase() : null;

  // 1. Verificar primero con catálogo activo en caché (Information Expert)
  try {
    const snapshot = readCatalogSnapshot();
    if (snapshot && Array.isArray(snapshot.data)) {
      for (const car of snapshot.data) {
        const modeloLower = (car.modelo || '').trim().toLowerCase();
        if (!modeloLower) continue;
        if (excludeLower && (excludeLower === modeloLower || excludeLower.includes(modeloLower))) {
          continue;
        }
        if (combined.includes(modeloLower)) {
          const formatted = `${car.marca} ${car.modelo}${car.anio ? ` ${car.anio}` : ''}`.trim();
          return formatted;
        }
      }
    }
  } catch {}

  // 2. Fallback a la lista exhaustiva de modelos conocidos
  for (const model of POPULAR_CAR_MODELS) {
    if (excludeLower && (excludeLower === model || excludeLower.includes(model))) {
      continue;
    }
    const regex = new RegExp(`\\b${escapeRegex(model)}\\b`, 'i');
    if (regex.test(combined)) {
      const yearMatch = combined.match(new RegExp(`${escapeRegex(model)}\\s+(20[12][0-9])`, 'i'));
      if (yearMatch) {
        return `${formatModelName(model)} ${yearMatch[1]}`;
      }
      return formatModelName(model);
    }
  }

  return null;
}

/**
 * Analiza la intención conversacional principal.
 */
function detectIntent(userTexts) {
  const combined = userTexts.join(' ').toLowerCase();

  if (
    combined.includes('permuta') ||
    combined.includes('parte de pago') ||
    combined.includes('tomar') ||
    combined.includes('toman') ||
    combined.includes('entregar')
  ) {
    return 'permuta';
  }

  if (
    combined.includes('financ') ||
    combined.includes('cuota') ||
    combined.includes('anticipo') ||
    combined.includes('crédito') ||
    combined.includes('credito')
  ) {
    return 'financiacion';
  }

  if (
    combined.includes('visita') ||
    combined.includes('verlo') ||
    combined.includes('probar') ||
    combined.includes('pasar') ||
    combined.includes('ir') ||
    combined.includes('coordinar')
  ) {
    return 'visita';
  }

  return 'consulta';
}

/**
 * Genera el mensaje ultraconciso para WhatsApp (Miguel Cabás).
 * Longitud objetivo: 90 - 130 caracteres (máximo estricto: ~135).
 *
 * @param {Array<{role: string, content: string}>} [messages]
 * @param {string} [explicitRef] - Parámetro opcional pasado en la URL (ej: whatsapp:miguel?ref=...)
 * @returns {string} Mensaje contextualizado listo para wa.me.
 */
export function buildConciseWhatsAppMessage(messages = null, explicitRef = '') {
  const msgs = messages || getChatSessionMessages();

  // Si no hay mensajes o solo está el saludo inicial sin interacción de usuario
  const hasUserInteraction = Array.isArray(msgs) && msgs.some((m) => m.role === 'user' && m.content?.trim());
  if (!hasUserInteraction && !explicitRef) {
    return DEFAULT_MIGUEL_MESSAGE;
  }

  // Si viene una referencia explícita (ej: "permuta_208_por_corolla" o similar)
  if (explicitRef) {
    const cleanRef = decodeURIComponent(explicitRef).replace(/_/g, ' ').trim();
    const candidate = `Hola Miguel, estuve hablando con CentroAI sobre ${cleanRef} y quería consultarte.`;
    if (candidate.length <= 135) return candidate;
  }

  const userMessages = (msgs || []).filter((m) => m.role === 'user').map((m) => m.content || '');
  if (userMessages.length === 0) {
    return DEFAULT_MIGUEL_MESSAGE;
  }

  const tradeInCar = extractUserTradeInCar(userMessages);
  const targetCar = extractTargetCatalogCar(msgs, tradeInCar);
  const intent = detectIntent(userMessages);

  // 1. Caso Permuta: el usuario ofreció un vehículo propio
  if (tradeInCar) {
    if (targetCar && targetCar.toLowerCase() !== tradeInCar.toLowerCase()) {
      // Ejemplo: "Hola Miguel, estuve hablando con CentroAI sobre el Corolla y permutar mi 208."
      const msg = `Hola Miguel, estuve hablando con CentroAI sobre el ${targetCar} y permutar mi ${tradeInCar}.`;
      if (msg.length <= 130) return msg;
      return `Hola Miguel, estuve viendo el ${targetCar} con CentroAI y quiero permutar mi ${tradeInCar}.`;
    }
    // Solo se detectó el auto a entregar
    return `Hola Miguel, estuve consultando con CentroAI en la web y me gustaría cotizar en permuta mi ${tradeInCar}.`;
  }

  // 2. Caso Financiación con auto de catálogo
  if (intent === 'financiacion' && targetCar) {
    return `Hola Miguel, estuve hablando con CentroAI sobre la financiación del ${targetCar} y consultar cuotas.`;
  }

  // 3. Caso Visita / Coordinación presencial
  if (intent === 'visita' && targetCar) {
    return `Hola Miguel, estuve hablando con CentroAI sobre el ${targetCar} y quería coordinar para ir a verlo.`;
  }

  // 4. Caso Auto de catálogo detectado (consulta puntual)
  if (targetCar) {
    return `Hola Miguel, estuve consultando con CentroAI sobre el ${targetCar} y quería hacerte unas preguntas.`;
  }

  // 5. Caso general pero con intención identificada
  if (intent === 'financiacion') {
    return 'Hola Miguel, estuve hablando con CentroAI sobre opciones de financiación y quería consultarte cuotas.';
  }
  if (intent === 'visita') {
    return 'Hola Miguel, estuve hablando con CentroAI y quería coordinar una visita a la agencia para ver vehículos.';
  }

  // 6. Fallback clásico de 111 caracteres
  return DEFAULT_MIGUEL_MESSAGE;
}
