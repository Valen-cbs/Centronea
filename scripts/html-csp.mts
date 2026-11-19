import { createHash } from 'node:crypto';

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

export function allowPhotoOrigins(html: string, bases: (string | undefined)[]) {
  const origins = new Set<string>();
  for (const value of bases) {
    if (!value?.trim()) continue;
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
      throw new Error('Los orígenes de fotos deben ser HTTPS sin credenciales, parámetros ni fragmento.');
    }
    origins.add(url.origin);
  }
  return html.replace(/\b(img-src|connect-src) ([^;]+);/g, (match, directive: string, sources: string) => {
    const added = [...origins].filter(origin => !sources.split(/\s+/).includes(origin));
    return added.length ? `${directive} ${sources} ${added.join(' ')};` : match;
  });
}
