/**
 * Extractor inteligente y conciso de contexto para WhatsApp comercial (Miguel Cabás).
 * Diseñado según SRP/GRASP y Clean Architecture:
 * - El catálogo activo de Centronea (catalogCache) es la fuente única de verdad para vehículos en venta.
 * - La detección de usados entregados por el cliente (trade-in) se basa en patrones sintácticos naturales
 *   del castellano rioplatense, sin listas estáticas ni diccionarios hardcodeados.
 * - El género gramatical se resuelve contextualmente a partir del uso del cliente o normas estándar RAE.
 * - Genera mensajes ultra-concisos (entre 90 y 130 caracteres).
 */

import { readCatalogSnapshot } from './catalogCache.js';
import { resolveActiveCar } from './activeCarContext.js';

export const CHAT_STORAGE_KEY = 'centronea_chat_session_v1';
export const DEFAULT_MIGUEL_MESSAGE =
  'Hola Miguel, te escribo desde la web de Centronea para hacerte una consulta.';

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Términos genéricos que no constituyen un nombre de modelo por sí solos.
 */
const GENERIC_VEHICLE_STOP_WORDS = new Set([
  'auto', 'autos', 'coche', 'coches', 'vehiculo', 'vehiculos', 'vehículo', 'vehículos',
  'usado', 'usados', 'unidad', 'unidades', 'modelo', 'modelos', 'mio', 'mío', 'mi',
  'un', 'una', 'el', 'la', 'los', 'las', 'este', 'esta', 'estos', 'estas', 'ese', 'esa',
  'parte', 'pago', 'permuta', 'permutas', 'permutar',
  'financiacion', 'financiación', 'cuota', 'cuotas', 'precio', 'precios', 'valor', 'valores',
  'ficha', 'info', 'informacion', 'información', 'visita', 'visitas',
  'contado', 'efectivo', 'descuento', 'descuentos', 'pesos', 'dolares', 'dólares', 'usd', 'ars',
  'tiene', 'tienen', 'cuanto', 'cuánto', 'sale', 'cuesta', 'cuestan', 'vale', 'valen',
  'entrega', 'anticipo', 'saldo', 'interesa', 'interesan', 'consulta', 'consultar',
  'pregunta', 'preguntar', 'contacto', 'contactar', 'agencia', 'local',
]);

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
      if (/^(4x4|4x2|awd|fwd|rwd|cvt|at|mt|xei|gli|tsi|tdi|hdi|gti|ltz|lt|rs|xls|xlt|glx|slx)$/i.test(word)) return word.toUpperCase();
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Normaliza y valida una cadena candidata a vehículo.
 * Si contiene únicamente términos genéricos ("mi auto", "un usado"), retorna null.
 */
function cleanCarCandidate(rawCandidate) {
  if (!rawCandidate) return null;
  const cleaned = rawCandidate
    .replace(/[¿?¡!(),.:;]/g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;

  const meaningful = words.filter((w) => !GENERIC_VEHICLE_STOP_WORDS.has(w.toLowerCase()));
  if (meaningful.length === 0) return null;

  return formatModelName(meaningful.join(' '));
}

/**
 * Patrones sintácticos naturales del castellano para identificar la oferta de un vehículo propio (trade-in),
 * sin requerir diccionarios ni listas rígidas de modelos.
 */
const TRADE_IN_SYNTAX_PATTERNS = [
  // 1. "tengo un/una/mi [vehículo]" (ej: "tengo un 208", "tengo un Corsa 2012")
  /(?:tengo|poseo)\s+(?:un\s+|una\s+|mi\s+)([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s-]{2,25}?)(?=\s*(?:[¿?¡!.,;]|\s+(?:para|en\s+permuta|en\s+parte|y\s+|que\s+|por\s+)\b|$))/i,

  // 2. "mi [vehículo] en parte de pago / permuta" (ej: "mi Gol en parte de pago")
  /(?:mi|un|una)\s+([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s-]{2,25}?)\s+(?:en\s+parte\s+de\s+pago|en\s+permuta|para\s+permutar)/i,

  // 3. "toman / aceptan [un/una/mi] [vehículo]?" o "toman [vehículo] en permuta?"
  /(?:toman|tomo|tomar|aceptan|aceptar)\s+(?:en\s+permuta\s+)?(?:un\s+|una\s+|mi\s+)?([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s-]{2,25}?)(?=\s*(?:[¿?¡!.,;]|\s+(?:en\s+permuta|en\s+parte\s+de\s+pago)\b|$))/i,

  // 4. "permuta / permutar / entregar mi [vehículo] por..." (ej: "permutar mi 208 por la Captur", "permuta 208 por Corolla")
  /(?:permuta|permutar|entregar|entregando|dar)\s+(?:mi\s+|un\s+|una\s+)?([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s-]{2,25}?)\s+por\b/i,

  // 5. "permuta por un/una [vehículo]?" (ej: "Aceptan permuta por un 208?")
  /(?:permuta|permutas)\s+por\s+(?:un\s+|una\s+|mi\s+)([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s-]{2,25}?)(?=\s*(?:[¿?¡!.,;]|\s+en\s+permuta\b|$))/i,
];

/**
 * Extrae menciones del vehículo propio que el usuario desea entregar en permuta.
 * Utiliza análisis sintáctico natural y excluye el auto de catálogo objetivo.
 *
 * @param {string[]} userTexts
 * @param {string|null} targetCar
 * @returns {string|null}
 */
function extractUserTradeInCar(userTexts, targetCar = null) {
  const combined = userTexts.join('. ').toLowerCase();
  const targetTokens = targetCar
    ? targetCar.toLowerCase().split(/\s+/).filter((t) => t.length >= 2)
    : [];

  const isPartOfTargetCar = (candidate) => {
    if (!targetCar) return false;
    const candLower = candidate.toLowerCase();
    return targetTokens.some((token) => candLower === token || candLower.includes(token));
  };

  for (const pattern of TRADE_IN_SYNTAX_PATTERNS) {
    const match = combined.match(pattern);
    if (match && match[1]) {
      const candidate = cleanCarCandidate(match[1]);
      if (candidate && !isPartOfTargetCar(candidate)) {
        return candidate;
      }
    }
  }

  return null;
}

/**
 * Extrae el vehículo de catálogo sobre el que se conversó.
 * Prioridad 1: Coincidencia con el catálogo activo en memoria (Information Expert).
 * Prioridad 2: Extracción sintáctica de la consulta del cliente (fallback si el catálogo no está cargado).
 *
 * @param {Array<{role: string, content: string}>} messages
 * @param {string} extraText
 * @param {string|null} excludeCar
 * @returns {string|null} Nombre oficial completo del modelo (ej: "Captur Intens CVT", "Corolla 2022").
 */
function extractTargetCatalogCar(messages, extraText = '', excludeCar = null, activeCar = null) {
  const allTexts = (messages || []).map((m) => m.content || '');
  if (extraText) {
    allTexts.push(extraText);
  }
  const combined = allTexts.join('. ').toLowerCase();
  const excludeLower = excludeCar ? excludeCar.toLowerCase() : null;

  // 1. Si en los mensajes hay enlaces directos a fichas /auto/:id
  const linkMatches = Array.from(combined.matchAll(/\/auto\/([a-z0-9_-]+)/gi));
  try {
    const snapshot = readCatalogSnapshot();
    const inventory = snapshot?.data || [];

    if (linkMatches.length > 0 && inventory.length > 0) {
      for (const match of linkMatches) {
        const carId = match[1];
        const found = inventory.find((c) => String(c.id).toLowerCase() === carId.toLowerCase());
        if (found && found.modelo) {
          const fullModelo = found.modelo.trim();
          if (!excludeLower || !fullModelo.toLowerCase().includes(excludeLower)) {
            return fullModelo;
          }
        }
      }
    }

    // 2. Buscar por coincidencia con el catálogo activo de Centronea (Information Expert)
    if (inventory.length > 0) {
      for (const car of inventory) {
        const fullModelo = (car.modelo || '').trim();
        if (!fullModelo) continue;
        const modeloLower = fullModelo.toLowerCase();
        if (excludeLower && (excludeLower === modeloLower || excludeLower.includes(modeloLower))) {
          continue;
        }

        // A. Si el texto contiene el modelo completo (ej: "captur intens cvt")
        if (combined.includes(modeloLower)) {
          return fullModelo;
        }

        // B. Si el texto contiene marca y primer token del modelo (ej: "renault captur")
        const marcaLower = (car.marca || '').trim().toLowerCase();
        const mainWord = modeloLower.split(/\s+/)[0];
        if (marcaLower && mainWord && combined.includes(`${marcaLower} ${mainWord}`)) {
          return fullModelo;
        }

        // C. Si el texto contiene la palabra clave principal del modelo (ej: "captur", "corolla", "hilux")
        if (mainWord && !GENERIC_VEHICLE_STOP_WORDS.has(mainWord)) {
          const regex = new RegExp(`\\b${escapeRegex(mainWord)}\\b`, 'i');
          if (regex.test(combined)) {
            return fullModelo;
          }
        }
      }
    }
  } catch {}

  // 3. Fallback cuando no hay catálogo en memoria: extraer de patrones sintácticos de consulta
  const targetQueryPatterns = [
    // 1. Consultas específicas de financiación / cuotas / precio / ficha / info
    /(?:financiaci[oó]n|cuotas|precio|valor|ficha|info|informaci[oó]n)\s+(?:del?\s+|de\s+la\s+|de\s+|sobre\s+|para\s+)?([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s.-]{2,25}?)(?=\s*(?:[¿?¡!.,;]|\s+(?:en|con|y|para|al|a)\b|$))/i,

    // 2. Intención de consulta / interés directo: "consultar por el/la [modelo]", "interesa el/la [modelo]"
    /(?:consultar|interesa|interesado|viendo|ver)\s+(?:por\s+|sobre\s+)?(?:el\s+|la\s+|del\s+|de\s+la\s+|de\s+|un\s+|una\s+)?([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s.-]{2,25}?)(?=\s*(?:[¿?¡!.,;]|\s+(?:en|con|y|para|al|a)\b|$))/i,

    // 3. "por el/la [modelo]"
    /\bpor\s+(?:el\s+|la\s+|un\s+|una\s+)?([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s.-]{2,25}?)(?=\s*(?:[¿?¡!.,;]|\s+(?:en|con|y|para|al|a)\b|$))/i,

    // 4. "ver / visitar / probar el/la [modelo]"
    /(?:visita|ver|probar|coordinar)\s+(?:para\s+ir\s+a\s+ver\s+)?(?:el\s+|la\s+)?([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s.-]{2,25}?)(?=\s*(?:[¿?¡!.,;]|\s+(?:al|en|con)\b|$))/i,

    // 5. "sobre el/la [modelo]"
    /sobre\s+(?:el\s+|la\s+)?([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\s.-]{2,25}?)(?=\s*(?:[¿?¡!.,;]|\s+(?:y|para|en)\b|$))/i,
  ];

  for (const pattern of targetQueryPatterns) {
    const match = combined.match(pattern);
    if (match && match[1]) {
      const candidate = cleanCarCandidate(match[1]);
      if (candidate) {
        if (excludeLower && candidate.toLowerCase().includes(excludeLower)) {
          continue;
        }
        return candidate;
      }
    }
  }

  // 4. Si no se detectó ningún auto por texto o enlace, pero tenemos un auto activo en pantalla
  if (activeCar && activeCar.modelo) {
    const candidate = formatModelName(activeCar.modelo);
    if (candidate && (!excludeLower || !candidate.toLowerCase().includes(excludeLower))) {
      return candidate;
    }
  }

  return null;
}

/**
 * Determina el artículo y pronombres gramaticales según el uso contextual del usuario o tipo vehicular.
 * Resuelve de forma dinámica sin listas hardcodeadas de modelos:
 * 1. Detecta si el cliente utilizó determinante femenino ("la", "de la", "verla") inmediatamente antes del auto.
 * 2. Detecta categorías vehiculares universales (camioneta, pickup, SUV).
 * 3. Consulta la descripción oficial del catálogo para verificar si clasifica como SUV/camioneta.
 * 4. Aplica la norma estándar RAE para automóviles ("el vehículo" -> masculino por defecto).
 *
 * @param {string} carName
 * @param {string} [contextText]
 * @returns {{ article: string, prepArticle: string, pronoun: string }}
 */
function getCarGrammar(carName, contextText = '') {
  if (!carName) return { article: 'el', prepArticle: 'del', pronoun: 'verlo' };

  const combined = (contextText || '').toLowerCase();
  const firstWord = carName.toLowerCase().split(/\s+/)[0];

  // 1. Detección por el determinante utilizado inmediatamente antes del modelo en el texto
  if (firstWord && combined) {
    const feminineMatch = new RegExp(`\\b(?:la|una|de\\s+la)\\s+(?:[a-z0-9_-]+\\s+)?${escapeRegex(firstWord)}\\b`, 'i');
    if (feminineMatch.test(combined)) {
      return { article: 'la', prepArticle: 'de la', pronoun: 'verla' };
    }
    const masculineMatch = new RegExp(`\\b(?:el|un|del)\\s+(?:[a-z0-9_-]+\\s+)?${escapeRegex(firstWord)}\\b`, 'i');
    if (masculineMatch.test(combined)) {
      return { article: 'el', prepArticle: 'del', pronoun: 'verlo' };
    }
  }

  // 2. Detección por categorías vehiculares universales en el nombre o contexto
  const fullText = `${carName} ${contextText}`.toLowerCase();
  if (/\b(?:camioneta|pickup|pick-up|suv|crossover|4x4)\b/i.test(fullText)) {
    return { article: 'la', prepArticle: 'de la', pronoun: 'verla' };
  }

  // 3. Consulta en el catálogo activo para verificar si la descripción oficial menciona SUV o camioneta
  try {
    const snapshot = readCatalogSnapshot();
    const inventory = snapshot?.data || [];
    const found = inventory.find((c) =>
      c.modelo && c.modelo.toLowerCase().includes(firstWord)
    );
    if (found) {
      const desc = `${found.descripcion || ''} ${found.modelo || ''}`.toLowerCase();
      if (/\b(?:camioneta|pickup|pick-up|suv|crossover|4x4)\b/i.test(desc)) {
        return { article: 'la', prepArticle: 'de la', pronoun: 'verla' };
      }
    }
  } catch {}

  // 4. Norma estándar RAE para automóviles: masculino por defecto
  return { article: 'el', prepArticle: 'del', pronoun: 'verlo' };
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
    combined.includes('verla') ||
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
 * Genera el mensaje ultraconciso y altamente profesional para WhatsApp (Miguel Cabás).
 * Longitud objetivo: 70 - 125 caracteres (máximo estricto: ~135).
 *
 * @param {Array<{role: string, content: string}>} [messages]
 * @param {string} [explicitRef] - Parámetro opcional pasado en la URL (ej: whatsapp:miguel?ref=...)
 * @param {Object|null} [activeCar] - Entidad del vehículo activo en pantalla
 * @returns {string} Mensaje contextualizado listo para wa.me.
 */
export function buildConciseWhatsAppMessage(messages = null, explicitRef = '', activeCar = null) {
  const msgs = messages || getChatSessionMessages() || [];
  const cleanRef = explicitRef ? decodeURIComponent(explicitRef).replace(/_/g, ' ').trim() : '';

  let resolvedActive = activeCar;
  if (!resolvedActive && typeof window !== 'undefined' && window.location?.pathname) {
    try {
      resolvedActive = resolveActiveCar(window.location.pathname);
    } catch {}
  }

  // 1. Extraer primero el vehículo de catálogo objetivo (Information Expert)
  const targetCar = extractTargetCatalogCar(msgs, cleanRef, null, resolvedActive);

  // Si no hay mensajes y tampoco explicitRef
  const hasUserInteraction = Array.isArray(msgs) && msgs.some((m) => m.role === 'user' && m.content?.trim());
  if (!hasUserInteraction && !cleanRef) {
    if (targetCar) {
      const grammar = getCarGrammar(targetCar);
      return `Hola Miguel, te escribo desde la web de Centronea: me interesa consultar por ${grammar.article} ${targetCar}.`;
    }
    return DEFAULT_MIGUEL_MESSAGE;
  }

  const userMessages = (msgs || []).filter((m) => m.role === 'user').map((m) => m.content || '');
  if (cleanRef) {
    userMessages.push(cleanRef);
  }

  // 2. Extraer el vehículo de permuta propio del usuario, pasando targetCar para evitar colisiones
  const tradeInCar = extractUserTradeInCar(userMessages, targetCar);
  const intent = detectIntent(userMessages);

  // Contexto lingüístico para resolver artículos y pronombres de forma natural
  const allUserContext = [...userMessages, cleanRef].join(' ');
  const grammar = targetCar ? getCarGrammar(targetCar, allUserContext) : { article: 'el', prepArticle: 'del', pronoun: 'verlo' };

  // 1. Caso Permuta:
  if (intent === 'permuta') {
    // A. El usuario ofreció un vehículo propio Y hay auto de catálogo objetivo
    if (tradeInCar && targetCar && targetCar.toLowerCase() !== tradeInCar.toLowerCase()) {
      return `Hola Miguel, te escribo desde la web: me gustaría permutar mi ${tradeInCar} por ${grammar.article} ${targetCar}.`;
    }

    // B. Hay auto de catálogo pero el usuario no detalló su propio auto aún
    if (targetCar) {
      return `Hola Miguel, te consulto desde la web por ${grammar.article} ${targetCar}: quería consultar si toman mi usado en permuta.`;
    }

    // C. Solo se detectó el auto propio a entregar
    if (tradeInCar) {
      return `Hola Miguel, te escribo desde la web de Centronea: me gustaría entregar mi ${tradeInCar} en permuta.`;
    }

    // D. Intención de permuta genérica ("¿Aceptan permutas?")
    return 'Hola Miguel, te escribo desde la web de Centronea: quería consultar si toman usados en permuta.';
  }

  // 2. Caso Financiación con auto de catálogo
  if (intent === 'financiacion' && targetCar) {
    return `Hola Miguel, te consulto desde la web sobre la financiación ${grammar.prepArticle} ${targetCar} y cuotas.`;
  }

  // 3. Caso Visita / Coordinación presencial con auto de catálogo
  if (intent === 'visita' && targetCar) {
    return `Hola Miguel, te escribo desde la web por ${grammar.article} ${targetCar}: quería coordinar para ir a ${grammar.pronoun} a la agencia.`;
  }

  // 4. Caso Auto de catálogo detectado (consulta general sobre el vehículo)
  if (targetCar) {
    return `Hola Miguel, te escribo desde la web de Centronea: me interesa consultar por ${grammar.article} ${targetCar}.`;
  }

  // 5. Caso intención identificada sin auto específico
  if (intent === 'financiacion') {
    return 'Hola Miguel, te escribo desde la web de Centronea: quería consultar sobre las opciones de financiación y cuotas.';
  }
  if (intent === 'visita') {
    return 'Hola Miguel, te escribo desde la web de Centronea: quería coordinar una visita a la agencia para ver vehículos.';
  }

  // 6. Si viene cleanRef pero no cayó en los casos anteriores, formatear elegantemente
  if (cleanRef) {
    return `Hola Miguel, te escribo desde la web de Centronea para consultarte por ${cleanRef}.`;
  }

  // 7. Fallback clásico limpio y conciso
  return DEFAULT_MIGUEL_MESSAGE;
}
