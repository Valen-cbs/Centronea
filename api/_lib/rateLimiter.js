import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

// Fallback en memoria si no están configuradas las credenciales de Upstash
const memoryCache = new Map();

let ratelimitInstance = null;

function getUpstashRatelimit() {
  if (ratelimitInstance) return ratelimitInstance;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (url && token) {
    const redis = new Redis({ url, token });
    ratelimitInstance = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(10, '60 s'), // Máximo 10 mensajes por minuto por IP
      analytics: true,
      prefix: 'centronea_chat',
    });
    return ratelimitInstance;
  }

  return null;
}

/**
 * Valida si la IP tiene permiso para enviar un mensaje.
 * @param {string} ip
 * @returns {Promise<{ success: boolean, limit: number, remaining: number, reset: number }>}
 */
export async function checkRateLimit(ip = 'anonymous') {
  const upstash = getUpstashRatelimit();

  if (upstash) {
    return await upstash.limit(ip);
  }

  // Fallback en memoria local (para desarrollo o si Upstash no está configurado)
  const now = Date.now();
  const windowMs = 60 * 1000;
  const maxRequests = 10;

  const userRecord = memoryCache.get(ip) || { count: 0, resetTime: now + windowMs };

  if (now > userRecord.resetTime) {
    userRecord.count = 1;
    userRecord.resetTime = now + windowMs;
  } else {
    userRecord.count += 1;
  }

  memoryCache.set(ip, userRecord);

  if (userRecord.count > maxRequests) {
    return {
      success: false,
      limit: maxRequests,
      remaining: 0,
      reset: Math.ceil((userRecord.resetTime - now) / 1000),
    };
  }

  return {
    success: true,
    limit: maxRequests,
    remaining: maxRequests - userRecord.count,
    reset: Math.ceil((userRecord.resetTime - now) / 1000),
  };
}
