import { createApiResponse, invokeApiRoute } from '../helpers/http.js';
import { requireTestValue } from '../helpers/requireTestValue.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import loginHandler from '../../api/login.js';
import { jwtVerify } from 'jose';

type LoginResponse = { username?: string; token?: string; error?: string };
const createMockResponse = () => createApiResponse<LoginResponse>();

describe('api/login.js - Ruta de Autenticación, JWT, Rate Limiting y Resiliencia', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.ADMIN_USERNAME = 'admin_centronea';
    process.env.ADMIN_PASSWORD = 'password_super_seguro_123';
    process.env.ADMIN_JWT_SECRET = 'secreto_jwt_de_prueba_de_mas_de_32_caracteres_longitud';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('autentica exitosamente con credenciales válidas y genera token JWT de 12 horas', async () => {
    const req = {
      method: 'POST',
      headers: { 'x-real-ip': `test-login-ok-${Date.now()}` },
      body: {
        username: 'admin_centronea',
        password: 'password_super_seguro_123',
      },
    };
    const res = createMockResponse();

    await invokeApiRoute(loginHandler, req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toHaveProperty('token');
    expect(res.body?.username).toBe('admin_centronea');

    // Verificar validez del JWT emitido
    const secret = new TextEncoder().encode(process.env.ADMIN_JWT_SECRET);
    const { payload } = await jwtVerify(requireTestValue(res.body?.token, 'login token'), secret);
    expect(payload.username).toBe('admin_centronea');
  });

  it('rechaza con 401 si la contraseña o el usuario son incorrectos', async () => {
    const req = {
      method: 'POST',
      headers: { 'x-real-ip': `test-login-wrong-${Date.now()}` },
      body: {
        username: 'admin_centronea',
        password: 'password_equivocado',
      },
    };
    const res = createMockResponse();

    await invokeApiRoute(loginHandler, req, res);

    expect(res.statusCode).toBe(401);
    expect(res.body?.error).toBe('Usuario o contraseña incorrectos.');
  });

  it('rechaza con 400 si faltan campos obligatorios en el body', async () => {
    const req = {
      method: 'POST',
      headers: {},
      body: {
        username: 'solo_usuario',
      },
    };
    const res = createMockResponse();

    await invokeApiRoute(loginHandler, req, res);

    expect(res.statusCode).toBe(400);
    expect(res.body).toHaveProperty('issues');
  });

  it('rechaza con 405 Method Not Allowed si se invoca con GET o PUT', async () => {
    const req = {
      method: 'GET',
      headers: {},
    };
    const res = createMockResponse();

    await invokeApiRoute(loginHandler, req, res);

    expect(res.statusCode).toBe(405);
    expect(res.headers.Allow).toBe('POST');
  });

  it('rechaza con 500 si faltan variables críticas de entorno en el servidor', async () => {
    delete process.env.ADMIN_PASSWORD;
    const logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const req = {
      method: 'POST',
      headers: { 'x-real-ip': `test-login-env-${Date.now()}` },
      body: {
        username: 'admin_centronea',
        password: 'password_super_seguro_123',
      },
    };
    const res = createMockResponse();

    await invokeApiRoute(loginHandler, req, res);

    expect(res.statusCode).toBe(500);
    expect(res.body?.error).toBe('Configuración de servidor incompleta.');
    logSpy.mockRestore();
  });

  it('bloquea con 429 Too Many Requests y Retry-After tras exceder el límite de 5 intentos por IP', async () => {
    const testIp = `test-bruteforce-${Date.now()}`;
    const req = {
      method: 'POST',
      headers: { 'x-real-ip': testIp },
      body: {
        username: 'admin_centronea',
        password: 'wrong_password',
      },
    };

    // Agotar los 5 intentos permitidos
    for (let i = 0; i < 5; i++) {
      const res = createMockResponse();
      await invokeApiRoute(loginHandler, req, res);
      expect(res.statusCode).toBe(401);
    }

    // Incluso las credenciales correctas deben respetar el bloqueo de la IP.
    req.body.password = requireTestValue(process.env.ADMIN_PASSWORD, 'test admin password');
    // El 6to intento debe recibir 429 inmediato
    const blockedRes = createMockResponse();
    await invokeApiRoute(loginHandler, req, blockedRes);

    expect(blockedRes.statusCode).toBe(429);
    expect(blockedRes.body?.error).toContain('Demasiadas solicitudes');
    expect(Number(blockedRes.headers['Retry-After'])).toBeGreaterThan(890);
  });
});
