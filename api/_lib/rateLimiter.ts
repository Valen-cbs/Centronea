import { HttpError } from './httpError.ts';
import { checkSharedLimit } from './sharedRateLimit.ts';
import type { RateLimitResult } from './sharedRateLimit.ts';
import type { IncomingMessage, ServerResponse } from 'node:http';

const LIMITS = { chat: 10, login: 5, transcribe: 15, transcribePreview: 12, tts: 120, parseCar: 15, catalogRead: 120 };
export type RateLimitScope = keyof typeof LIMITS;
type IpSource = Pick<IncomingMessage, 'headers' | 'socket'>;
const memory = new Map<string, { until: number; count: number }>();
const WINDOW_MS = 60000;
const MAX_MEMORY_KEYS = 10000;
const CLEANUP_INTERVAL_MS = 1000;
let nextCleanupAt = 0;

// Barrido periódico por petición, sin timers ni consultas a Neon.
function pruneExpired(now: number) {
  for (const [key, record] of memory) if (record.until <= now) memory.delete(key);
  nextCleanupAt = now + CLEANUP_INTERVAL_MS;
}

export async function checkLimit(scope: RateLimitScope, ip = 'anonymous'): Promise<RateLimitResult> {
  const limit = LIMITS[scope];
  if (!Object.hasOwn(LIMITS, scope)) throw new Error('Unknown rate limit scope');
  // El login ya reserva sus intentos globalmente en loginProtection.
  if (scope !== 'login') {
    const shared = await checkSharedLimit(scope, ip, limit, WINDOW_MS);
    if (shared) return shared;
  }
  const now = Date.now();
  if (now >= nextCleanupAt) pruneExpired(now);
  const key = `${scope}:${ip}`;
  if (!memory.has(key) && memory.size >= MAX_MEMORY_KEYS) {
    throw new HttpError(503, 'El servicio está temporalmente ocupado.');
  }
  const previous = memory.get(key);
  const record = previous && previous.until > now ? previous : { count: 0, until: now + WINDOW_MS };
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
 * En Vercel, x-real-ip identifica al cliente y equivale a x-forwarded-for.
 * La plataforma sobrescribe x-forwarded-for para prevenir spoofing; no se
 * presupone que concatene la IP del cliente al final de una cadena externa.
 * La selección de la última dirección es sólo el fallback para otros proxies.
 * Fuera de Vercel, confiar en estas cabeceras requiere un proxy confiable.
 * https://vercel.com/docs/headers/request-headers
 */
export function getClientIp(req: IpSource): string {
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) return realIp.trim();
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    const parts = forwarded.split(',').map((s) => s.trim()).filter(Boolean);
    const address = parts.at(-1);
    if (address) return address;
  }
  return req.socket?.remoteAddress || 'anonymous';
}

export async function enforceRateLimit(req: IpSource, res: Pick<ServerResponse, 'setHeader'>, scope: RateLimitScope) {
  const result = await checkLimit(scope, getClientIp(req));
  if (!result.success) {
    res.setHeader('Retry-After', String(result.reset));
    throw new HttpError(429, 'Demasiadas solicitudes. Esperá un minuto y reintentá.');
  }
}

export const checkRateLimit = (ip?: string) => checkLimit('chat', ip);
export const checkLoginRateLimit = (ip?: string) => checkLimit('login', ip);
