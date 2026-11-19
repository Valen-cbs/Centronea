import { createHmac } from 'node:crypto';
import { HttpError } from './httpError.ts';
import { getClientIp } from './rateLimiter.ts';
import type { ServerResponse } from 'node:http';

const WINDOW_MS = 15 * 60 * 1000;
const LIMIT = 5;
interface LoginCounter {
  count: number;
  until: number;
}

const memory = new Map<string, LoginCounter>();

// Reserva atómica: cuenta fallos e intentos en curso, evitando ráfagas concurrentes.
// El quinto intento inicia 15 minutos completos; los rechazos no extienden el bloqueo.
const RESERVE = `
local count = tonumber(redis.call('GET', KEYS[1]) or '0')
if count >= 5 then return {0, redis.call('PTTL', KEYS[1])} end
count = redis.call('INCR', KEYS[1])
if count == 1 or count == 5 then redis.call('PEXPIRE', KEYS[1], 900000) end
return {1, redis.call('PTTL', KEYS[1])}
`;
const RELEASE = `
if tonumber(redis.call('GET', KEYS[1]) or '0') > 0 then redis.call('DECR', KEYS[1]) end
return 1
`;

async function command(url: string, token: string, script: string, key: string): Promise<unknown> {
  try {
    if (new URL(url).protocol !== 'https:') throw new Error('HTTPS required');
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['EVAL', script, 1, key]),
      signal: AbortSignal.timeout(2500),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Redis unavailable');
    const body: unknown = await response.json();
    if (typeof body !== 'object' || body === null || ('error' in body && body.error) ||
        !('result' in body) || body.result == null) throw new Error('Invalid Redis response');
    return body.result;
  } catch {
    // No degradar silenciosamente a contadores aislados si el servicio configurado falla.
    throw new HttpError(503, 'El acceso administrativo no está disponible temporalmente. Reintentá en unos minutos.');
  }
}

export async function reserveLoginAttempt(
  req: Parameters<typeof getClientIp>[0], res: Pick<ServerResponse, 'setHeader'>,
): Promise<() => Promise<void>> {
  const url = process.env.LOGIN_REDIS_REST_URL;
  const token = process.env.LOGIN_REDIS_REST_TOKEN;
  if (Boolean(url) !== Boolean(token)) {
    throw new HttpError(503, 'Configuración de protección del login incompleta.');
  }
  // HMAC evita almacenar la IP en claro en Redis o en los registros.
  const secret = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new HttpError(500, 'Configuración de servidor incompleta.');
  const key = `centronea:login:v1:${createHmac('sha256', secret).update(getClientIp(req)).digest('hex')}`;
  let allowed: 0 | 1;
  let ttl: number;
  let record: LoginCounter | undefined;
  if (url && token) {
    const result = await command(url, token, RESERVE, key);
    if (!Array.isArray(result) || (result[0] !== 0 && result[0] !== 1) ||
        typeof result[1] !== 'number' || !Number.isFinite(result[1]) || result[1] <= 0) {
      throw new HttpError(503, 'El acceso administrativo no está disponible temporalmente.');
    }
    allowed = result[0];
    ttl = result[1];
  } else {
    const now = Date.now();
    for (const [entry, value] of memory) if (value.until <= now) memory.delete(entry);
    record = memory.get(key);
    if (!record) {
      if (memory.size >= 10000) throw new HttpError(503, 'El servicio está temporalmente ocupado.');
      record = { count: 0, until: now + WINDOW_MS };
      memory.set(key, record);
    }
    allowed = record.count < LIMIT ? 1 : 0;
    if (allowed) {
      record.count += 1;
      if (record.count === LIMIT) record.until = now + WINDOW_MS;
    }
    ttl = record.until - now;
  }
  if (!allowed) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil(ttl / 1000))));
    throw new HttpError(429, 'Demasiadas solicitudes de acceso. Esperá a que termine el bloqueo temporal y reintentá.');
  }
  // Un éxito libera únicamente su propia reserva, sin borrar fallos de otras peticiones.
  return async () => {
    if (url && token) await command(url, token, RELEASE, key);
    else if (record && memory.get(key) === record) record.count = Math.max(0, record.count - 1);
  };
}
