const STATIC_ROUTES = Object.fromEntries(['login', 'upload', 'autos', 'chat', 'transcribe', 'tts', 'config', 'sitemap', 'og-preview', 'parse-car']
  .map(name => [`/api/${name}`, `./api/${name}.js`]));
const MAX_BODY_BYTES = 4 * 1024 * 1024 + 64 * 1024;

export function createDevApiMiddleware(loadModule) {
  return async (req, res, next) => {
    const url = new URL(req.url, 'http://localhost');
    if (!url.pathname.startsWith('/api/') && url.pathname !== '/sitemap.xml') return next();
    res.status = code => { res.statusCode = code; return res; };
    res.send = data => res.end(data);
    res.json = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); };
    res.redirect = (status, location) => { res.statusCode = status; res.setHeader('Location', location); res.end(); };
    req.query = Object.fromEntries(url.searchParams);
    let file = STATIC_ROUTES[url.pathname];
    if (url.pathname === '/sitemap.xml') file = STATIC_ROUTES['/api/sitemap'];
    if (url.pathname === '/api/maintenance/media-cleanup') file = './api/maintenance/media-cleanup.js';
    const match = url.pathname.match(/^\/api\/autos\/([^/]+)(\/fotos)?$/);
    if (match) { req.query.id = match[1]; file = match[2] ? './api/autos/[id]/fotos.js' : './api/autos/[id].js'; }
    if (!file) return res.status(404).json({ error: 'Ruta no encontrada.' });
    try {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
        let length = 0;
        const chunks = [];
        for await (const chunk of req) {
          length += chunk.length;
          if (length > MAX_BODY_BYTES) return res.status(413).json({ error: 'La petición es demasiado grande.' });
          chunks.push(chunk);
        }
        try { req.body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}; }
        catch { return res.status(400).json({ error: 'JSON inválido.' }); }
      }
      const { default: handler } = await loadModule(file);
      return await handler(req, res);
    } catch (error) {
      console.error('[API local]', error);
      if (!res.headersSent) return res.status(500).json({ error: 'Error interno del servidor.' });
      if (!res.writableEnded) res.end();
    }
  };
}
