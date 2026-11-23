import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { configurePhotoHtml, hardenHtmlCsp } from '../scripts/html-csp.mts';

it('replaces unrestricted inline scripts with hashes of the exact trusted source', () => {
  const original = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const hardened = hardenHtmlCsp(original);
  const scriptPolicy = hardened.match(/script-src\s+([^;]+);/)?.[1];
  if (!scriptPolicy) throw new Error('Falta la directiva script-src');
  expect(scriptPolicy).not.toContain('unsafe-inline');
  expect(scriptPolicy).not.toContain('unsafe-eval');
  for (const [, attributes, source] of original.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (!/\bsrc\s*=/i.test(attributes) && source.trim()) {
      expect(scriptPolicy).toContain(createHash('sha256').update(source).digest('base64'));
    }
  }
  expect(scriptPolicy).toContain(createHash('sha256').update("this.media='all'").digest('base64'));
  expect(scriptPolicy).not.toContain(createHash('sha256').update('alert(document.cookie)').digest('base64'));
  expect(hardened).toContain("style-src 'self' 'unsafe-inline'");
});

it('deriva las pistas de conexión y CSP del origen del entorno', () => {
  const original = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const origin = 'https://media.preview.example';
  const configured = configurePhotoHtml(original, origin + '/vehicle-media/');
  expect(configured).toContain('<link rel="preconnect" href="' + origin + '" />');
  expect(configured).toContain('<link rel="dns-prefetch" href="' + origin + '" />');
  for (const [, policy] of configured.matchAll(/(?:img-src|connect-src) ([^;]+);/g)) {
    expect(policy.split(' ')).toContain(origin);
  }
  expect(configured).not.toContain('/vehicle-media/');
  expect(configurePhotoHtml(original, '')).toBe(original);
  expect(() => configurePhotoHtml(original, 'http://media.preview.example')).toThrow();
});
