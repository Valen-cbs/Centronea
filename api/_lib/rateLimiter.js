import { HttpError } from './httpError.js';

const LIMITS = { chat: 10, login: 5, transcribe: 15, tts: 120, parseCar: 15 };
const memory = new Map();
const WINDOW_MS = 60000;
const MAX_MEMORY_KEYS = 10000;

export async function checkLimit(scope, ip = 'anonymous') {
  const limit = LIMITS[scope];
  if (!limit) throw new Error('Unknown rate limit scope');
  const now = Date.now();
  for (const [key, record] of memory) if (record.until <= now) memory.delete(key);
  const key = `${scope}:${ip}`;
  if (!memory.has(key) && memory.size >= MAX_MEMORY_KEYS) {
    throw new HttpError(503, 'El servicio está temporalmente ocupado.');
  }
  const record = memory.get(key) || { count: 0, until: now + WINDOW_MS };
  record.count += 1;
  memory.set(key, record);
  return {
    success: record.count <= limit,
    limit,
    remaining: Math.max(0, limit - record.count),
    reset: Math.max(1, Math.ceil((record.until - now) / 1000)),
  };
}

/**
 * Extrae la dirección IP del cliente de forma segura contra spoofing de cabeceras.
 *
 * En Vercel:
 * 1. `x-real-ip` es asignado por el Edge CDN de Vercel con la IP directa de conexión (inmune a spoofing).
 * 2. Fallback `x-forwarded-for`: Si un atacante inyecta cabeceras `X-Forwarded-For` falsas ("spoofing"),
 *    el proxy confiable de borde siempre concatena la IP real al final de la cadena ("client, proxy1, real_edge_ip").
 *    Por tanto, `parts.pop()` toma la última IP agregada por la infraestructura confiable inmediata.
 * 3. Fallback `socket.remoteAddress` para entornos locales / pruebas.
 *
 * @param {import('http').IncomingMessage} req
 * @returns {string}
 */
export function getClientIp(req) {
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) return realIp.trim();
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    const parts = forwarded.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length) return parts.pop();
  }
  return req.socket?.remoteAddress || 'anonymous';
}

export async function enforceRateLimit(req, res, scope) {
  const result = await checkLimit(scope, getClientIp(req));
  if (!result.success) {
    res.setHeader('Retry-After', String(result.reset));
    throw new HttpError(429, 'Demasiadas solicitudes. Esperá un minuto y reintentá.');
  }
}

export const checkRateLimit = (ip) => checkLimit('chat', ip);
export const checkLoginRateLimit = (ip) => checkLimit('login', ip);
