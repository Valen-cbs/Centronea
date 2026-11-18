import { createHmac } from 'node:crypto';
import { HttpError } from './httpError.ts';

// Reserva y TTL en una operación atómica, sin recorrer colecciones ni reintentar INCR.
const RESERVE = `
local count = tonumber(redis.call('GET', KEYS[1]) or '0')
if count < tonumber(ARGV[1]) then
  count = redis.call('INCR', KEYS[1])
  if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[2]) end
else
  return {0, 0, redis.call('PTTL', KEYS[1])}
end
return {1, tonumber(ARGV[1]) - count, redis.call('PTTL', KEYS[1])}
`;

export async function checkSharedLimit(scope, ip, limit, windowMs) {
  const explicit = process.env.RATE_LIMIT_REDIS_REST_URL || process.env.RATE_LIMIT_REDIS_REST_TOKEN;
  const url = explicit ? process.env.RATE_LIMIT_REDIS_REST_URL : process.env.LOGIN_REDIS_REST_URL;
  const token = explicit ? process.env.RATE_LIMIT_REDIS_REST_TOKEN : process.env.LOGIN_REDIS_REST_TOKEN;
  if (!url && !token) return null;
  try {
    const secret = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET;
    if (!url || !token || !secret || new URL(url).protocol !== 'https:') throw new Error('Invalid configuration');
    const key = `centronea:limit:v1:${scope}:${createHmac('sha256', secret).update(ip).digest('hex')}`;
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(1500),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['EVAL', RESERVE, 1, key, limit, windowMs]),
    });
    if (!response.ok) throw new Error('Unavailable');
    const body = await response.json();
    const result = body.result;
    if (body.error || !Array.isArray(result) || result.length !== 3 ||
        ![0, 1].includes(result[0]) || !Number.isInteger(result[1]) || result[1] < 0 ||
        result[1] > limit || !Number.isFinite(result[2]) || result[2] <= 0) throw new Error('Invalid response');
    return { success: result[0] === 1, limit, remaining: result[1], reset: Math.max(1, Math.ceil(result[2] / 1000)) };
  } catch {
    // Una caída del limitador configurado no habilita consumo ilimitado de proveedores.
    throw new HttpError(503, 'El servicio está temporalmente ocupado. Reintentá en unos instantes.');
  }
}
