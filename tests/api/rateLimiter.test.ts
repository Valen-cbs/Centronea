import { describe, it, expect, vi } from 'vitest';
import { Socket } from 'node:net';
import {
  checkRateLimit,
  checkLoginRateLimit,
  getClientIp,
} from '../../api/_lib/rateLimiter.js';

function socketFrom(remoteAddress: string): Socket {
  return Object.defineProperty(new Socket(), 'remoteAddress', { value: remoteAddress });
}

describe('Rate Limiter (In-Memory Fallback)', () => {
  it('debe permitir hasta 5 intentos en login y bloquear en el 6to', async () => {
    const testIp = `test-login-ip-${Date.now()}`;

    // Primeros 5 intentos deben ser permitidos
    for (let i = 1; i <= 5; i++) {
      const res = await checkLoginRateLimit(testIp);
      expect(res.success).toBe(true);
      expect(res.limit).toBe(5);
      expect(res.remaining).toBe(5 - i);
    }

    // El 6to intento debe ser denegado
    const blockedRes = await checkLoginRateLimit(testIp);
    expect(blockedRes.success).toBe(false);
    expect(blockedRes.remaining).toBe(0);
    expect(blockedRes.reset).toBeGreaterThan(0);
  });

  it('debe permitir hasta 10 mensajes en chat y bloquear en el 11vo', async () => {
    const testIp = `test-chat-ip-${Date.now()}`;

    for (let i = 1; i <= 10; i++) {
      const res = await checkRateLimit(testIp);
      expect(res.success).toBe(true);
      expect(res.limit).toBe(10);
      expect(res.remaining).toBe(10 - i);
    }

    const blockedRes = await checkRateLimit(testIp);
    expect(blockedRes.success).toBe(false);
    expect(blockedRes.remaining).toBe(0);
    expect(blockedRes.reset).toBeGreaterThan(0);
  });

  it('no debe mezclar contadores entre IPs distintas', async () => {
    const ipA = `test-ip-a-${Date.now()}`;
    const ipB = `test-ip-b-${Date.now()}`;

    const resA = await checkLoginRateLimit(ipA);
    const resB = await checkLoginRateLimit(ipB);

    expect(resA.success).toBe(true);
    expect(resB.success).toBe(true);
    expect(resA.remaining).toBe(4);
    expect(resB.remaining).toBe(4);
  });

  describe('getClientIp (Anti-Spoofing & Resolution)', () => {
    it('prioriza x-real-ip sobre x-forwarded-for y remoteAddress', () => {
      const req = {
        headers: {
          'x-real-ip': '203.0.113.195',
          'x-forwarded-for': '198.51.100.1, 198.51.100.2',
        },
        socket: socketFrom('127.0.0.1'),
      };
      expect(getClientIp(req)).toBe('203.0.113.195');
    });

    it('extrae la última IP confiable de x-forwarded-for cuando x-real-ip no está presente (anti-spoofing)', () => {
      const req = {
        headers: {
          'x-forwarded-for': '1.1.1.1, 10.0.0.1, 198.51.100.50',
        },
        socket: socketFrom('127.0.0.1'),
      };
      expect(getClientIp(req)).toBe('198.51.100.50');
    });

    it('recurre a socket.remoteAddress si no hay cabeceras de proxy', () => {
      const req = {
        headers: {},
        socket: socketFrom('192.168.1.100'),
      };
      expect(getClientIp(req)).toBe('192.168.1.100');
    });

    it('retorna anonymous si no hay cabeceras ni socket disponible', () => {
      expect(getClientIp({ headers: {}, socket: new Socket() })).toBe('anonymous');
      expect(Reflect.apply(getClientIp, undefined, [{}])).toBe('anonymous');
      expect(Reflect.apply(getClientIp, undefined, [{ headers: null, socket: null }])).toBe('anonymous');
    });
  });
});

it('renueva una ventana expirada aunque todavía no corresponda el barrido general', async () => {
  const now = Date.now();
  const spy = vi.spyOn(Date, 'now').mockReturnValue(now);
  try {
    const ip = 'expiration-between-sweeps';
    for (let i = 0; i < 5; i++) await checkLoginRateLimit(ip);
    expect((await checkLoginRateLimit(ip)).success).toBe(false);
    spy.mockReturnValue(now + 59999);
    await checkRateLimit('trigger-cleanup-before-expiration');
    spy.mockReturnValue(now + 60000);
    expect(await checkLoginRateLimit(ip)).toMatchObject({ success: true, remaining: 4, reset: 60 });
  } finally {
    spy.mockRestore();
  }
});
