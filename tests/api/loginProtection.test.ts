import { Socket } from 'node:net';
import { afterEach, expect, it, vi } from 'vitest';
import { reserveLoginAttempt } from '../../api/_lib/loginProtection.js';

const req = (ip: string) => ({ headers: { 'x-real-ip': ip }, socket: new Socket() });
const res = () => ({ setHeader: vi.fn() });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function local() {
  vi.stubEnv('ADMIN_JWT_SECRET', 'test-secret');
  vi.stubEnv('LOGIN_REDIS_REST_URL', '');
  vi.stubEnv('LOGIN_REDIS_REST_TOKEN', '');
}
it('bloquea 15 minutos desde el quinto fallo, sin extenderlo con los rechazos', async () => {
  local();
  const now = vi.spyOn(Date, 'now').mockReturnValue(100000);
  for (let i = 0; i < 4; i++) await reserveLoginAttempt(req('lockout'), res());
  now.mockReturnValue(160000);
  await reserveLoginAttempt(req('lockout'), res());
  const response = res();
  await expect(reserveLoginAttempt(req('lockout'), response)).rejects.toMatchObject({ status: 429 });
  expect(response.setHeader).toHaveBeenCalledWith('Retry-After', '900');
  now.mockReturnValue(160000 + 899000);
  await expect(reserveLoginAttempt(req('lockout'), res())).rejects.toMatchObject({ status: 429 });
  now.mockReturnValue(160000 + 900000);
  await expect(reserveLoginAttempt(req('lockout'), res())).resolves.toBeTypeOf('function');
});
it('libera el éxito sin borrar fallos ajenos y mantiene las IPs aisladas', async () => {
  local();
  for (let i = 0; i < 4; i++) await reserveLoginAttempt(req('success'), res());
  const release = await reserveLoginAttempt(req('success'), res());
  await release();
  await reserveLoginAttempt(req('success'), res());
  await expect(reserveLoginAttempt(req('success'), res())).rejects.toMatchObject({ status: 429 });
  await expect(reserveLoginAttempt(req('other'), res())).resolves.toBeTypeOf('function');
});
it('usa una reserva Redis atómica y envía una clave HMAC, sin la IP en claro', async () => {
  local();
  vi.stubEnv('LOGIN_REDIS_REST_URL', 'https://redis.example');
  vi.stubEnv('LOGIN_REDIS_REST_TOKEN', 'secret-redis-token');
  const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ result: [1, 900000] }) });
  vi.stubGlobal('fetch', fetch);
  const release = await reserveLoginAttempt(req('203.0.113.42'), res());
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe('https://redis.example');
  expect(options.headers.Authorization).toBe('Bearer secret-redis-token');
  const body = JSON.parse(options.body);
  expect(body[0]).toBe('EVAL');
  expect(body[3]).toMatch(/^centronea:login:v1:[a-f0-9]{64}$/);
  expect(options.body).not.toContain('203.0.113.42');
  await release();
  expect(fetch).toHaveBeenCalledTimes(2);
});
it('respeta un bloqueo compartido recibido desde otra instancia', async () => {
  local();
  vi.stubEnv('LOGIN_REDIS_REST_URL', 'https://redis.example');
  vi.stubEnv('LOGIN_REDIS_REST_TOKEN', 'token');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ result: [0, 42000] }) }));
  const response = res();
  await expect(reserveLoginAttempt(req('distributed'), response)).rejects.toMatchObject({ status: 429 });
  expect(response.setHeader).toHaveBeenCalledWith('Retry-After', '42');
});
it('rechaza de forma segura si Redis falla o la configuración está incompleta', async () => {
  local();
  vi.stubEnv('LOGIN_REDIS_REST_URL', 'https://redis.example');
  await expect(reserveLoginAttempt(req('outage'), res())).rejects.toMatchObject({ status: 503 });
  vi.stubEnv('LOGIN_REDIS_REST_TOKEN', 'token');
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network secret')));
  await expect(reserveLoginAttempt(req('outage'), res())).rejects.toMatchObject({ status: 503 });
});
it('reserva como máximo cinco intentos concurrentes de la misma IP', async () => {
  local();
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => reserveLoginAttempt(req('concurrent'), res())));
  expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(5);
  const rejected = results.filter(result => result.status === 'rejected');
  expect(rejected).toHaveLength(15);
  for (const result of rejected) expect(result.reason.status).toBe(429);
});
