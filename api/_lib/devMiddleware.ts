import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ApiRequest, ApiResponse, ApiRoute } from './apiHandler.ts';
import { AUDIO_BINARY_CONTENT_TYPE, MAX_MEDIA_JSON_BYTES } from '../../shared/mediaTransport.ts';
import { PHOTO_BINARY_CONTENT_TYPE } from '../../shared/photoUploadTransport.ts';

const STATIC_ROUTES = Object.fromEntries(['login', 'upload', 'autos', 'chat', 'transcribe', 'tts', 'config', 'sitemap', 'og-preview', 'parse-car']
  .map(name => [`/api/${name}`, `./api/${name}.ts`]));
const MAX_BODY_BYTES = MAX_MEDIA_JSON_BYTES;

export function createDevApiMiddleware(loadModule: (path: string) => Promise<{ default?: ApiRoute }>) {
  return async (incoming: IncomingMessage, outgoing: ServerResponse, next: () => void) => {
    const req: IncomingMessage & ApiRequest = incoming;
    const res = outgoing as ApiResponse;
    const url = new URL(req.url ?? '', 'http://localhost');
    if (!url.pathname.startsWith('/api/') && url.pathname !== '/sitemap.xml') return next();
    res.status = code => { res.statusCode = code; return res; };
    res.send = data => { res.end(data); };
    res.json = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); };
    res.redirect = (status, location) => { res.statusCode = status; res.setHeader('Location', location); res.end(); };
    req.query = Object.fromEntries(url.searchParams);
    let file = STATIC_ROUTES[url.pathname];
    if (url.pathname === '/sitemap.xml') file = STATIC_ROUTES['/api/sitemap'];
    const match = url.pathname.match(/^\/api\/autos\/([^/]+)(\/fotos)?$/);
    if (match) {
      req.query.id = match[1];
      if (match[2]) req.query.fotosOnly = '1';
      file = './api/autos/[id].ts';
    }
    if (!file) return res.status(404).json({ error: 'Ruta no encontrada.' });
    try {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method ?? '')) {
        let length = 0;
        const chunks: Buffer[] = [];
        for await (const chunk of req) {
          length += chunk.length;
          if (length > MAX_BODY_BYTES) return res.status(413).json({ error: 'La petición es demasiado grande.' });
          chunks.push(chunk);
        }
        if ((url.pathname === '/api/transcribe' && req.headers['content-type'] === AUDIO_BINARY_CONTENT_TYPE) ||
          (url.pathname === '/api/upload' && req.headers['content-type'] === PHOTO_BINARY_CONTENT_TYPE)) {
          req.body = Buffer.concat(chunks, length);
        } else {
          try { req.body = length ? JSON.parse(Buffer.concat(chunks, length).toString()) : {}; }
          catch { return res.status(400).json({ error: 'JSON inválido.' }); }
        }
      }
      const { default: handler } = await loadModule(file);
      if (!handler) throw new Error('El módulo de la ruta no exporta un controlador.');
      return await handler(req, res);
    } catch (error) {
      console.error('[API local]', error);
      if (!res.headersSent) return res.status(500).json({ error: 'Error interno del servidor.' });
      if (!res.writableEnded) res.end();
    }
  };
}
