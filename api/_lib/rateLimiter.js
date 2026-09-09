import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

// Fallbacks en memoria si no están configuradas las credenciales de Upstash
const chatMemoryCache = new Map();
const loginMemoryCache = new Map();

let chatRatelimitInstance = null;
let loginRatelimitInstance = null;

function getUpstashChatRatelimit() {
  if (chatRatelimitInstance) return chatRatelimitInstance;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (url && token) {
    const redis = new Redis({ url, token });
    chatRatelimitInstance = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(10, '60 s'), // Máximo 10 mensajes por minuto por IP
      analytics: true,
      prefix: 'centronea_chat',
    });
    return chatRatelimitInstance;
  }

  return null;
}

function getUpstashLoginRatelimit() {
  if (loginRatelimitInstance) return loginRatelimitInstance;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (url && token) {
    const redis = new Redis({ url, token });
    loginRatelimitInstance = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(5, '60 s'), // Máximo 5 intentos por minuto por IP
      analytics: true,
      prefix: 'centronea_login',
    });
    return loginRatelimitInstance;
  }

  return null;
}

function evaluateMemoryRateLimit(cacheMap, ip, maxRequests, windowMs = 60 * 1000) {
  const now = Date.now();
  const userRecord = cacheMap.get(ip) || { count: 0, resetTime: now + windowMs };

  if (now > userRecord.resetTime) {
    userRecord.count = 1;
    userRecord.resetTime = now + windowMs;
  } else {
    userRecord.count += 1;
  }

  cacheMap.set(ip, userRecord);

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

/**
 * Valida si la IP tiene permiso para enviar un mensaje en el chat.
 * @param {string} ip
 * @returns {Promise<{ success: boolean, limit: number, remaining: number, reset: number }>}
 */
export async function checkRateLimit(ip = 'anonymous') {
  const upstash = getUpstashChatRatelimit();
  if (upstash) {
    return await upstash.limit(ip);
  }
  return evaluateMemoryRateLimit(chatMemoryCache, ip, 10);
}

/**
 * Valida si la IP tiene permiso para realizar un intento de inicio de sesión.
 * Límite estricto de 5 intentos por minuto.
 * @param {string} ip
 * @returns {Promise<{ success: boolean, limit: number, remaining: number, reset: number }>}
 */
export async function checkLoginRateLimit(ip = 'anonymous') {
  const upstash = getUpstashLoginRatelimit();
  if (upstash) {
    return await upstash.limit(ip);
  }
  return evaluateMemoryRateLimit(loginMemoryCache, ip, 5);
}
