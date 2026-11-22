import { invokeApiRoute } from '../helpers/http.js';
import type { OutgoingHttpHeaders } from 'node:http';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { autoServiceMock } = vi.hoisted(() => ({
  autoServiceMock: {
    getAutoDetail: vi.fn(),
    getSitemapCars: vi.fn(),
  },
}));

vi.mock('../../api/_services/autoService.js', () => ({
  getAutoDetail: autoServiceMock.getAutoDetail,
  getSitemapCars: autoServiceMock.getSitemapCars,
}));

import ogPreviewHandler from '../../api/og-preview.js';
import sitemapHandler from '../../api/sitemap.js';

function createMockResponse() {
  return {
    statusCode: 200,
    headers: {} as OutgoingHttpHeaders,
    body: null as string | Buffer | null,
    redirectUrl: null as string | null,
    setHeader(key: string, value: OutgoingHttpHeaders[string]) {
      this.headers[key] = value;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    send(content: string | Buffer) {
      this.body = content;
      return this;
    },
    end(content: string | Buffer) {
      this.body = content;
      return this;
    },
    redirect(status: number, url: string) {
      this.statusCode = status;
      this.redirectUrl = url;
      return this;
    },
  };
}

describe('SEO & Social Previews (og-preview.js & sitemap.js)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('api/og-preview.js (WhatsApp, Social Sharing & XSS Defense)', () => {
    const validCarUuid = '00000000-0000-4000-8000-000000000001';

    it('genera HTML con Open Graph tags válidos y cabeceras Edge CDN', async () => {
      autoServiceMock.getAutoDetail.mockResolvedValueOnce({
        id: validCarUuid,
        marca: 'Toyota',
        modelo: 'Hilux SRV',
        anio: 2023,
        kilometros: 35000,
        precio: 34000,
        precio_ars: null,
        estado: 'Usado',
        fotos: ['https://r2.centronea.com/autos/hilux.webp'],
      });

      const req = {
        method: 'GET',
        query: { id: validCarUuid },
      };
      const res = createMockResponse();

      await invokeApiRoute(ogPreviewHandler, req, res);

      expect(res.statusCode).toBe(200);
      expect(res.headers['Content-Type']).toBe('text/html; charset=utf-8');
      expect(res.headers['Cache-Control']).toBe('public, s-maxage=300, stale-while-revalidate=3600');
      expect(res.body).toContain('<meta property="og:title" content="Toyota Hilux SRV (2023) | Centronea Automotores" />');
      expect(res.body).toContain('<meta property="og:image" content="https://r2.centronea.com/autos/hilux.webp" />');
      expect(res.body).toContain('$34.000 USD');
      expect(res.body).toContain('35.000 km');
    });

    it('escapa etiquetas y caracteres HTML en marca y modelo para prevenir inyecciones XSS en el HTML generado', async () => {
      autoServiceMock.getAutoDetail.mockResolvedValueOnce({
        id: validCarUuid,
        marca: '<script>alert("xss")</script>Ford',
        modelo: 'Ranger "Limited" & <Special>',
        anio: 2024,
        kilometros: 0,
        precio: 40000,
        estado: 'Nuevo',
        fotos: [],
      });

      const req = {
        method: 'GET',
        query: { id: validCarUuid },
      };
      const res = createMockResponse();

      await invokeApiRoute(ogPreviewHandler, req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body).not.toContain('<script>alert');
      expect(res.body).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;Ford');
      expect(res.body).toContain('&amp;');
      expect(res.body).toContain('0 km');
      expect(res.body).toContain('Nuevo');
    });

    it('redirige con 302 a https://centronea.com si el ID no es un UUID válido', async () => {
      const req = {
        method: 'GET',
        query: { id: 'invalid-non-uuid' },
      };
      const res = createMockResponse();

      await invokeApiRoute(ogPreviewHandler, req, res);

      expect(res.statusCode).toBe(302);
      expect(res.redirectUrl).toBe('https://centronea.com');
      expect(autoServiceMock.getAutoDetail).not.toHaveBeenCalled();
    });

    it('redirige con 302 a https://centronea.com si el auto no existe en la base de datos', async () => {
      autoServiceMock.getAutoDetail.mockResolvedValueOnce(null);

      const req = {
        method: 'GET',
        query: { id: validCarUuid },
      };
      const res = createMockResponse();

      await invokeApiRoute(ogPreviewHandler, req, res);

      expect(res.statusCode).toBe(302);
      expect(res.redirectUrl).toBe('https://centronea.com');
    });

    it('rechaza con 405 Method Not Allowed si se invoca con POST', async () => {
      const req = { method: 'POST' };
      const res = createMockResponse();

      await invokeApiRoute(ogPreviewHandler, req, res);

      expect(res.statusCode).toBe(405);
      expect(res.headers.Allow).toEqual(['GET']);
    });
  });

  describe('api/sitemap.js (Sitemap XML y Fallback de Base de Datos)', () => {
    it('genera sitemap XML estándar con todos los autos activos y cabeceras de caché', async () => {
      autoServiceMock.getSitemapCars.mockResolvedValueOnce([
        { id: 'uuid-1', updated_at: '2026-09-20T12:00:00Z' },
        { id: 'uuid-2', updated_at: null },
      ]);

      const req = { method: 'GET' };
      const res = createMockResponse();

      await invokeApiRoute(sitemapHandler, req, res);

      expect(res.statusCode).toBe(200);
      expect(res.headers['Content-Type']).toBe('application/xml; charset=utf-8');
      expect(res.headers['Cache-Control']).toBe('public, s-maxage=3600, stale-while-revalidate=86400');
      expect(res.body).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(res.body).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
      expect(res.body).toContain('<loc>https://centronea.com/</loc>');
      expect(res.body).toContain('<loc>https://centronea.com/auto/uuid-1</loc>');
      expect(res.body).toContain('<lastmod>2026-09-20</lastmod>');
      expect(res.body).toContain('<loc>https://centronea.com/auto/uuid-2</loc>');
    });

    it('responde con XML de fallback válido con código 200 si la base de datos se encuentra offline', async () => {
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      autoServiceMock.getSitemapCars.mockRejectedValueOnce(new Error('PostgreSQL cold start timeout'));

      const req = { method: 'GET' };
      const res = createMockResponse();

      await invokeApiRoute(sitemapHandler, req, res);

      expect(res.statusCode).toBe(200);
      expect(res.headers['Content-Type']).toBe('application/xml; charset=utf-8');
      expect(res.body).toContain('<?xml version="1.0" encoding="UTF-8"?>');
      expect(res.body).toContain('<loc>https://centronea.com/</loc>');
      expect(res.body).toContain('</urlset>');

      errSpy.mockRestore();
    });

    it('rechaza con 405 Method Not Allowed si se intenta acceder con método distinto de GET', async () => {
      const req = { method: 'POST' };
      const res = createMockResponse();

      await invokeApiRoute(sitemapHandler, req, res);

      expect(res.statusCode).toBe(405);
      expect(res.headers.Allow).toEqual(['GET']);
    });
  });
});
