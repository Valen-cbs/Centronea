import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { hardenHtmlCsp } from '../scripts/html-csp.mts';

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
