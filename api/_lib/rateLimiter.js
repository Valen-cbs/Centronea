import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { HttpError } from './httpError.js';

const LIMITS = { chat: 10, login: 5, transcribe: 15, tts: 120, parseCar: 15 };
const instances = new Map();
const memory = new Map();
const WINDOW_MS = 60000;
const MAX_MEMORY_KEYS = 10000;

export function requiresSharedRateLimit() {
  return process.env.VERCEL_ENV === 'production'
    || process.env.NODE_ENV === 'production'
    || process.env.RATE_LIMIT_REQUIRE_REDIS === 'true';
}

export async function checkLimit(scope, ip = 'anonymous') {
  const limit = LIMITS[scope];
  if (!limit) throw new Error('Unknown rate limit scope');
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    if (!instances.has(scope)) instances.set(scope, new Ratelimit({
      redis: new Redis({ url, token }), limiter: Ratelimit.slidingWindow(limit, '60 s'),
      prefix: `centronea_${scope}`,
    }));
    try {
      const result = await instances.get(scope).limit(ip);
      return { ...result, reset: Math.max(1, Math.ceil((result.reset - Date.now()) / 1000)) };
    } catch {
      throw new HttpError(503, 'El servicio está temporalmente ocupado. Reintentá en unos instantes.');
    }
  }
  // El fallback es local a la instancia. Permitir exigir Redis sin cambiar el código.
  if (requiresSharedRateLimit()) {
    throw new HttpError(503, 'El servicio está temporalmente ocupado.');
  }
  const now = Date.now();
  for (const [key, record] of memory) if (record.until <= now) memory.delete(key);
  const key = `${scope}:${ip}`;
  if (!memory.has(key) && memory.size >= MAX_MEMORY_KEYS) throw new HttpError(503, 'El servicio está temporalmente ocupado.');
  const record = memory.get(key) || { count: 0, until: now + WINDOW_MS };
  record.count += 1;
  memory.set(key, record);
  return { success: record.count <= limit, limit, remaining: Math.max(0, limit - record.count), reset: Math.max(1, Math.ceil((record.until - now) / 1000)) };
}

export function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  return (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.socket?.remoteAddress) || 'anonymous';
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
