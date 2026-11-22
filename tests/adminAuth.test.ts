import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getAdminSession,
  isAdminAuthenticated,
  logoutAdmin,
  loginAdmin,
} from '../src/lib/adminAuth.js';

describe('adminAuth - Gestión de Sesión y Autenticación Administrativa en Cliente', () => {
  it('identifica un bloqueo 429 aunque el servidor devuelva HTML y conserva Retry-After', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false, status: 429,
      headers: new Headers({ 'Retry-After': '120' }),
      json: async () => { throw new Error('HTML response'); },
    }));
    expect(await loginAdmin('admin', 'incorrecta')).toEqual({ ok: false, blocked: true, retryAfter: 120 });
  });
  let mockStorage: Record<string, string> = {};
  let eventDispatched: Pick<Event, 'type'> | null = null;

  beforeEach(() => {
    mockStorage = {};
    eventDispatched = null;

    const fakeSessionStorage = {
      getItem: vi.fn((key: string) => mockStorage[key] ?? null),
      setItem: vi.fn((key: string, value: string) => {
        mockStorage[key] = String(value);
      }),
      removeItem: vi.fn((key: string) => {
        delete mockStorage[key];
      }),
      clear: vi.fn(() => {
        mockStorage = {};
      }),
    };

    const fakeWindow = {
      sessionStorage: fakeSessionStorage,
      dispatchEvent: vi.fn((event: Pick<Event, 'type'>) => {
        eventDispatched = event;
      }),
    };

    vi.stubGlobal('window', fakeWindow);
    vi.stubGlobal('CustomEvent', class {
      readonly type: string;

      constructor(type: string) {
        this.type = type;
      }
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('retorna null cuando no hay sesión en sessionStorage', () => {
    expect(getAdminSession()).toBeNull();
    expect(isAdminAuthenticated()).toBe(false);
  });

  it('retorna la sesión parseada cuando existe en sessionStorage', () => {
    const session = {
      username: 'miguel',
      token: 'jwt-token-valido',
      loggedAt: '2026-09-19T22:00:00.000Z',
    };
    mockStorage['centronea_admin_session'] = JSON.stringify(session);

    expect(getAdminSession()).toEqual(session);
    expect(isAdminAuthenticated()).toBe(true);
  });

  it('maneja de forma defensiva JSON corrupto limpiando la clave dañada', () => {
    mockStorage['centronea_admin_session'] = '{ json-corrupto ';

    expect(getAdminSession()).toBeNull();
    expect(mockStorage['centronea_admin_session']).toBeUndefined();
    expect(isAdminAuthenticated()).toBe(false);
  });

  it('logoutAdmin remueve la sesión y dispara el CustomEvent centronea_admin_auth', () => {
    mockStorage['centronea_admin_session'] = JSON.stringify({ token: 'abc' });

    logoutAdmin();

    expect(mockStorage['centronea_admin_session']).toBeUndefined();
    expect(eventDispatched).not.toBeNull();
    expect(eventDispatched?.type).toBe('centronea_admin_auth');
    expect(isAdminAuthenticated()).toBe(false);
  });

  it('loginAdmin autentica con éxito, guarda el token y emite el evento', async () => {
    const fakeResponse = {
      ok: true,
      status: 200,
      json: async () => ({ token: 'jwt-12345', username: 'miguel' }),
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(fakeResponse));

    const result = await loginAdmin('miguel', 'password123');

    expect(result).toEqual({ ok: true });
    expect(mockStorage['centronea_admin_session']).toBeDefined();
    const stored = JSON.parse(mockStorage['centronea_admin_session']);
    expect(stored.username).toBe('miguel');
    expect(stored.token).toBe('jwt-12345');
    expect(eventDispatched?.type).toBe('centronea_admin_auth');
  });

  it('loginAdmin maneja rechazo 401 con mensaje de error sin persistir sesión', async () => {
    const fakeResponse = {
      ok: false,
      status: 401,
      json: async () => ({ error: 'Usuario o contraseña incorrectos.' }),
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(fakeResponse));

    const result = await loginAdmin('miguel', 'wrongpass');

    expect(result.ok).toBe(false);
    expect(result.message).toBe('Usuario o contraseña incorrectos.');
    expect(mockStorage['centronea_admin_session']).toBeUndefined();
  });

  it('loginAdmin maneja errores de red gracefully', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network error')));

    const result = await loginAdmin('miguel', 'pass');

    expect(result.ok).toBe(false);
    expect(result.message).toBe('Error de conexión con el servidor.');
  });
});
