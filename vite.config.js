import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function apiDevPlugin() {
  return {
    name: 'api-dev-server',
    configureServer(server) {
      // Inyectar variables de .env en process.env para que los handlers de /api tengan acceso
      const env = loadEnv('development', process.cwd(), '');
      Object.assign(process.env, env);

      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api')) {
          return next();
        }

        const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        const pathname = url.pathname;

        try {
          if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
            const buffers = [];
            for await (const chunk of req) {
              buffers.push(chunk);
            }
            const rawBody = Buffer.concat(buffers).toString();
            try {
              req.body = JSON.parse(rawBody);
            } catch {
              req.body = rawBody;
            }
          }

          req.query = Object.fromEntries(url.searchParams.entries());

          res.status = (code) => {
            res.statusCode = code;
            return res;
          };
          res.send = (data) => {
            return res.end(data);
          };
          res.json = (data) => {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(data));
          };

          if (pathname === '/api/login') {
            const { default: handler } = await server.ssrLoadModule('./api/login.js');
            return handler(req, res);
          }
          if (pathname === '/api/upload') {
            const { default: handler } = await server.ssrLoadModule('./api/upload.js');
            return handler(req, res);
          }
          if (pathname === '/api/autos') {
            const { default: handler } = await server.ssrLoadModule('./api/autos.js');
            return handler(req, res);
          }
          if (pathname === '/api/chat') {
            const { default: handler } = await server.ssrLoadModule('./api/chat.js');
            return handler(req, res);
          }
          if (pathname === '/api/transcribe') {
            const { default: handler } = await server.ssrLoadModule('./api/transcribe.js');
            return handler(req, res);
          }
          if (pathname === '/api/tts') {
            const { default: handler } = await server.ssrLoadModule('./api/tts.js');
            return handler(req, res);
          }
          if (pathname === '/api/config') {
            const { default: handler } = await server.ssrLoadModule('./api/config.js');
            return handler(req, res);
          }
          if (pathname === '/api/sitemap' || pathname === '/sitemap.xml') {
            const { default: handler } = await server.ssrLoadModule('./api/sitemap.js');
            return handler(req, res);
          }
          if (pathname === '/api/og-preview') {
            const { default: handler } = await server.ssrLoadModule('./api/og-preview.js');
            return handler(req, res);
          }
          if (pathname === '/api/parse-car') {
            const { default: handler } = await server.ssrLoadModule('./api/parse-car.js');
            return handler(req, res);
          }
          const fotosMatch = pathname.match(/^\/api\/autos\/([^/]+)\/fotos$/);
          if (fotosMatch) {
            req.query.id = fotosMatch[1];
            const { default: handler } = await server.ssrLoadModule('./api/autos/[id]/fotos.js');
            return handler(req, res);
          }
          const autoIdMatch = pathname.match(/^\/api\/autos\/([^/]+)$/);
          if (autoIdMatch) {
            req.query.id = autoIdMatch[1];
            const { default: handler } = await server.ssrLoadModule('./api/autos/[id].js');
            return handler(req, res);
          }

          next();
        } catch (err) {
          console.error('API Dev Middleware Error:', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err.message }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  Object.assign(process.env, env);

  return {
    plugins: [react(), apiDevPlugin()],
    server: {
      host: true,
      port: 5173,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('framer-motion') || id.includes('motion-dom')) {
                return 'vendor-motion';
              }
              if (id.includes('swiper')) {
                return 'vendor-swiper';
              }
              if (id.includes('@dnd-kit')) {
                return 'vendor-dnd';
              }
              if (id.includes('lucide-react')) {
                return 'vendor-icons';
              }
              if (id.includes('react') || id.includes('react-dom') || id.includes('react-router')) {
                return 'vendor-react';
              }
            }
          },
        },
      },
    },
  };
});
