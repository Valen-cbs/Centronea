import { requireTestValue } from './helpers/requireTestValue.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { api, ApiError, chatApi } from '../src/lib/apiClient.js';
import * as adminAuth from '../src/lib/adminAuth.js';

describe('src/lib/apiClient.js', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe('ApiError', () => {
    it('sets name, message, status, and issues', () => {
      const err = new ApiError('Error de validación', 400, [{ path: 'marca', message: 'Requerido' }]);
      expect(err.name).toBe('ApiError');
      expect(err.message).toBe('Error de validación');
      expect(err.status).toBe(400);
      expect(err.issues).toHaveLength(1);
    });
  });

  describe('api HTTP methods', () => {
    it('api.get builds query strings and executes fetch', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: [{ id: 1 }] }),
      });

      const data = await api.get('/api/autos', { page: 1, query: 'Hilux' });

      expect(global.fetch).toHaveBeenCalledWith(
        '/api/autos?page=1&query=Hilux',
        expect.objectContaining({
          cache: 'default',
          headers: expect.objectContaining({ 'Content-Type': 'application/json' }),
        })
      );
      expect(data).toEqual({ data: [{ id: 1 }] });
    });

    it('api.post sends JSON payload with POST method', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ id: 'new-id' }),
      });

      const payload = { marca: 'Toyota', modelo: 'Corolla' };
      const data = await api.post('/api/autos', payload);

      expect(global.fetch).toHaveBeenCalledWith(
        '/api/autos',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify(payload),
        })
      );
      expect(data).toEqual({ id: 'new-id' });
    });

    it('api.put sends JSON payload with PUT method', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      });

      const payload = { precio: 15000 };
      const data = await api.put('/api/autos/1', payload);

      expect(global.fetch).toHaveBeenCalledWith(
        '/api/autos/1',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify(payload),
        })
      );
      expect(data).toEqual({ ok: true });
    });

    it('api.delete sends DELETE request', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      });

      const data = await api.delete('/api/autos/1');

      expect(global.fetch).toHaveBeenCalledWith(
        '/api/autos/1',
        expect.objectContaining({
          method: 'DELETE',
        })
      );
      expect(data).toEqual({ ok: true });
    });
  });

  describe('Deduplication & Error Handling', () => {
    it('deduplicates concurrent public GET requests to the same endpoint', async () => {
      let fetchCalls = 0;
      global.fetch = vi.fn().mockImplementation(() => {
        fetchCalls++;
        return new Promise((resolve) => {
          setTimeout(() => {
            resolve({
              ok: true,
              status: 200,
              json: async () => ({ total: 10 }),
            });
          }, 30);
        });
      });

      const [res1, res2] = await Promise.all([
        api.get('/api/config'),
        api.get('/api/config'),
      ]);

      expect(fetchCalls).toBe(1);
      expect(res1).toEqual({ total: 10 });
      expect(res2).toEqual({ total: 10 });
    });

    it('does not attach Authorization and preserves cache default on public GET requests even if admin session is active', async () => {
      vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue({ token: 'active-admin-token' });
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: [] }),
      });

      await api.get('/api/autos');

      expect(global.fetch).toHaveBeenCalledWith(
        '/api/autos',
        expect.objectContaining({
          cache: 'default',
          headers: {
            'Content-Type': 'application/json',
          },
        })
      );
      const [, request] = vi.mocked(global.fetch).mock.calls[0];
      expect(new Headers(request?.headers).has('Authorization')).toBe(false);
    });

    it('attaches Authorization on admin GET requests when admin session is active', async () => {
      vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue({ token: 'active-admin-token' });
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: [] }),
      });

      await api.get('/api/autos', { photos: 'all' });

      expect(global.fetch).toHaveBeenCalledWith(
        '/api/autos?photos=all',
        expect.objectContaining({
          cache: 'no-store',
          headers: expect.objectContaining({
            Authorization: 'Bearer active-admin-token',
          }),
        })
      );
    });

    it('calls logoutAdmin if status is 401 and an admin session was active', async () => {
      const logoutSpy = vi.spyOn(adminAuth, 'logoutAdmin').mockImplementation(() => {});
      vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue({ token: 'admin-token-123' });

      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        json: async () => ({ error: 'Sesión expirada' }),
      });

      await expect(api.get('/api/admin/check')).rejects.toThrow(ApiError);
      expect(logoutSpy).toHaveBeenCalled();
    });

    it.each(['new-token', 'same-token'])('mantiene una sesión nueva con %s tras un 401 tardío', async (token) => {
      const logout = vi.spyOn(adminAuth, 'logoutAdmin').mockImplementation(() => {});
      const session = vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue({ token: 'same-token', loggedAt: 'first-login' });
      const { promise, resolve: respond } = Promise.withResolvers<Response>();
      global.fetch = vi.fn(() => promise);
      const pending = api.get('/api/config', { scope: 'admin' });
      session.mockReturnValue({ token, loggedAt: 'second-login' });
      respond(new Response('{"error":"Sesión vencida"}', { status: 401 }));
      await expect(pending).rejects.toMatchObject({ status: 401 });
      expect(logout).not.toHaveBeenCalled();
    });

    it('mantiene la sesión si la petición pública no envió el token', async () => {
      const logout = vi.spyOn(adminAuth, 'logoutAdmin').mockImplementation(() => {});
      vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue({ token: 'active-session' });
      global.fetch = vi.fn().mockResolvedValue(new Response('{"error":"Unauthorized"}', { status: 401 }));
      await expect(api.get('/api/autos')).rejects.toMatchObject({ status: 401 });
      expect(logout).not.toHaveBeenCalled();
    });

    it('handles 502/504 non-JSON HTML responses gracefully throwing structured ApiError', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 504,
        statusText: 'Gateway Timeout',
        json: async () => {
          throw new SyntaxError('Unexpected token < in JSON at position 0');
        },
      });

      await expect(api.get('/api/autos')).rejects.toMatchObject({
        name: 'ApiError',
        status: 504,
        message: 'Respuesta inválida del servidor.',
      });
    });

    it('cleans up inFlightRequests on network rejection allowing subsequent retry', async () => {
      let callCount = 0;
      global.fetch = vi.fn().mockImplementation(() => {
        callCount++;
        if (callCount === 1) {
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({ ok: true }),
        });
      });

      // Primer intento: falla por desconexión
      await expect(api.get('/api/autos')).rejects.toThrow('Failed to fetch');

      // Segundo intento inmediato: inFlightRequests debe haberse limpiado en el finally y permitir reintentar
      const retryResult = await api.get('/api/autos');
      expect(retryResult).toEqual({ ok: true });
      expect(callCount).toBe(2);
    });
  });

  describe('chatApi (Voz y Asistente Streaming)', () => {
    describe('streamChat', () => {
      it('normaliza el historial anterior y conserva completo el mensaje actual', async () => {
        global.fetch = vi.fn().mockResolvedValue({ ok: true });
        const long = 'L'.repeat(2501);
        await chatApi.streamChat({ messages: [
          { role: 'system', content: 'Entrada guardada' },
          { role: 'assistant', content: long },
          { role: 'user', content: '¿Sigue disponible?' },
        ] });
        const body = JSON.parse(requireTestValue(vi.mocked(global.fetch).mock.calls[0][1]?.body, 'JSON body').toString());
        expect(body.messages).toEqual([
          { role: 'assistant', content: long.slice(0, 2500) },
          { role: 'user', content: '¿Sigue disponible?' },
        ]);
      });

      it('filtra mensajes vacíos y conserva los últimos diez mensajes', async () => {
        global.fetch = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
        });

        const manyMessages = Array.from({ length: 15 }, (_, i) => ({
          role: i % 2 === 0 ? 'user' : 'assistant',
          content: `Mensaje ${i + 1}`,
        }));
        // Agregar uno con espacios o vacío
        manyMessages.push({ role: 'user', content: '   ' });

        // Conserva los últimos 10 mensajes válidos.
        await chatApi.streamChat({ messages: manyMessages });
        const chatCallBody = JSON.parse(requireTestValue(vi.mocked(global.fetch).mock.calls[0][1]?.body, 'JSON request body').toString());
        expect(chatCallBody.messages).toHaveLength(10);
        expect(chatCallBody.messages[9].content).toBe('Mensaje 15');
        expect(chatCallBody).not.toHaveProperty('mode');
      });

      it('incluye currentCarId en el payload si se especifica', async () => {
        global.fetch = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
        });

        await chatApi.streamChat({
          messages: [{ role: 'user', content: '¿Qué auto es este?' }],
          currentCarId: 'car-123',
        });

        const callBody = JSON.parse(requireTestValue(vi.mocked(global.fetch).mock.calls[0][1]?.body, 'JSON request body').toString());
        expect(callBody.currentCarId).toBe('car-123');
      });

      it('arroja error con el mensaje devuelto por el backend si response.ok es false', async () => {
        global.fetch = vi.fn().mockResolvedValue({
          ok: false,
          status: 429,
          statusText: 'Too Many Requests',
          json: async () => ({ error: 'Límite de mensajes alcanzado.' }),
        });

        await expect(
          chatApi.streamChat({ messages: [{ role: 'user', content: 'Hola' }] })
        ).rejects.toThrow('Límite de mensajes alcanzado.');
      });
    });

    describe('synthesizeSpeech', () => {
      it('envía incluso textos personales cortos por POST sin caché ni datos en la URL', async () => {
        const fakeBuffer = new ArrayBuffer(8);
        global.fetch = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          arrayBuffer: async () => fakeBuffer,
        });

        const text = 'Miguel, mi teléfono es 3624000000.';
        const controller = new AbortController();
        const result = await chatApi.synthesizeSpeech({ text, signal: controller.signal });
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/tts',
          expect.objectContaining({
            method: 'POST',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, voice: 'es-AR-TomasNeural' }),
            signal: controller.signal,
          })
        );
        expect(result).toBe(fakeBuffer);
      });

      it('utiliza POST con body JSON para textos largos (>= 500 caracteres)', async () => {
        const longText = 'Auto excelente. '.repeat(40);
        expect(longText.length).toBeGreaterThanOrEqual(500);

        const fakeBuffer = new ArrayBuffer(8);
        global.fetch = vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          arrayBuffer: async () => fakeBuffer,
        });

        const result = await chatApi.synthesizeSpeech({ text: longText, voice: 'es-AR-TomasNeural' });
        expect(global.fetch).toHaveBeenCalledWith(
          '/api/tts',
          expect.objectContaining({
            method: 'POST',
            cache: 'no-store',
            body: JSON.stringify({ text: longText, voice: 'es-AR-TomasNeural' }),
          })
        );
        expect(result).toBe(fakeBuffer);
      });

      it('arroja error descriptivo cuando la síntesis de voz falla', async () => {
        global.fetch = vi.fn().mockResolvedValue({
          ok: false,
          status: 503,
          statusText: 'Service Unavailable',
        });

        await expect(
          chatApi.synthesizeSpeech({ text: 'Hola' })
        ).rejects.toThrow('Error HTTP 503 al sintetizar voz');
      });
    });
  });
});

it('separa peticiones de catálogo tras invalidar y conserva la deduplicación nueva', async () => {
  vi.spyOn(adminAuth, 'getAdminSession').mockReturnValue(null);
  const { promise: old, resolve: resolveOld } = Promise.withResolvers<Response>();
  const { promise: fresh, resolve: resolveNew } = Promise.withResolvers<Response>();
  const fetchMock = vi.fn().mockReturnValueOnce(old).mockReturnValueOnce(fresh);
  vi.stubGlobal('fetch', fetchMock);
  try {
    const first = api.get('/api/autos');
    api.invalidateCatalogRequests();
    const second = api.get('/api/autos');
    resolveOld(Response.json({ total: 1 }));
    await first;
    const third = api.get('/api/autos');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/autos', '/api/autos']);
    resolveNew(Response.json({ total: 2 }));
    expect(await second).toEqual({ total: 2 });
    expect(await third).toEqual({ total: 2 });
  } finally {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
});
