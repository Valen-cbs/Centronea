import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { api, ApiError } from '../src/lib/apiClient.js';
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
      expect(global.fetch.mock.calls[0][1].headers.Authorization).toBeUndefined();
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
  });
});
