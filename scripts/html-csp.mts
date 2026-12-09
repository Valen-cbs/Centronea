import { createHash } from 'node:crypto';
import { parsePhotoBase } from '../shared/photoBase.ts';

// Hashes del HTML final: permite únicamente los scripts y handlers incluidos
// en la compilación, sin autorizar cualquier script inline en producción.
export function hardenHtmlCsp(html: string) {
  const hashes = new Set<string>();
  const addHash = (source: string) => hashes.add(`'sha256-${createHash('sha256').update(source).digest('base64')}'`);
  for (const [, attributes, source] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!/\bsrc\s*=/i.test(attributes) && source.trim()) addHash(source);
  }
  // Este handler carga la fuente asíncrona; conservar su comportamiento sin unsafe-inline.
  if (html.includes('onload="this.media=\'all\'"')) addHash("this.media='all'");
  return html.replace(/script-src\s+[^;]+;/, `script-src 'self' 'unsafe-hashes' ${[...hashes].join(' ')} https://www.googletagmanager.com;`);
}

export function configurePhotoHtml(html: string, primary?: string) {
  if (!primary?.trim()) return html;
  const { origin } = parsePhotoBase(primary);
  const configured = html.replace(/\b(img-src|connect-src) ([^;]+);/g, (match, directive: string, sources: string) =>
    sources.split(/\s+/).includes(origin) ? match : `${directive} ${sources} ${origin};`);
  return configured.replace('</head>',
    `  <link rel="preconnect" href="${origin}" />\n    <link rel="dns-prefetch" href="${origin}" />\n  </head>`);
}

export function preloadHome(html: string, homeModule: string) {
  // El mismo HTML sirve a la portada, las fichas y el área privada.
  return html.replace('<!-- home-preload -->', `<script>
    if (location.pathname === '/') {
      for (const href of ['/api/autos', '/api/config', ${JSON.stringify(homeModule)}]) {
        const link = document.createElement('link');
        link.href = href;
        link.crossOrigin = 'anonymous';
        if (href.startsWith('/api/')) {
          link.rel = 'preload';
          link.as = 'fetch';
        } else {
          link.rel = 'modulepreload';
        }
        document.head.append(link);
      }
    }
  </script>`);
}
