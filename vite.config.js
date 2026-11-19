import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

import { createDevApiMiddleware } from './api/_lib/devMiddleware.ts';
import { assertServerOnlySecrets } from './scripts/security-env.mjs';
import { hardenHtmlCsp } from './scripts/html-csp.mjs';

function apiDevPlugin() {
  return {
    name: 'api-dev-server',
    configureServer(server) {
      server.middlewares.use(createDevApiMiddleware(path => server.ssrLoadModule(path)));
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  assertServerOnlySecrets({ ...process.env, ...env });
  Object.assign(process.env, env);

  return {
    plugins: [react(), apiDevPlugin(), {
      name: 'production-script-csp',
      apply: 'build',
      transformIndexHtml: { order: 'post', handler: hardenHtmlCsp },
    }],
    server: {
      host: true,
      port: 5173,
      allowedHosts: ['.trycloudflare.com'],
    },
    build: {
      target: 'esnext',
      cssCodeSplit: true,
      reportCompressedSize: false,
      rollupOptions: {
        onwarn(warning, warn) {
          if (warning.code === 'INVALID_ANNOTATION' && warning.id?.includes('/zod/')) return;
          warn(warning);
        },
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('framer-motion') || id.includes('motion-dom')) return 'vendor-motion';
            if (id.includes('swiper')) return 'vendor-swiper';
            if (id.includes('@dnd-kit')) return 'vendor-dnd';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('zod')) return 'vendor-zod';
            if (id.includes('@vercel/analytics')) return 'vendor-analytics';
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router')) return 'vendor-react';
          },
        },
      },
    },
  };
});
