import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import { expect, it, vi } from 'vitest';
import type { ApiRequest } from '../../api/_lib/apiHandler.js';
import { createDevApiMiddleware } from '../../api/_lib/devMiddleware.js';

function exchange(url: string, body?: string | Buffer) {
  const request: IncomingMessage & ApiRequest = new IncomingMessage(new Socket());
  request.url = url;
  request.method = body === undefined ? 'GET' : 'POST';
  if (body !== undefined) request.push(Buffer.from(body));
  request.push(null);
  return { request, response: new ServerResponse(request) };
}

it('routes the sitemap alias and dynamic vehicle paths', async () => {
  const handler = vi.fn();
  const load = vi.fn().mockResolvedValue({ default: handler });
  const middleware = createDevApiMiddleware(load);
  const sitemap = exchange('/sitemap.xml');
  await middleware(sitemap.request, sitemap.response, vi.fn());
  expect(load).toHaveBeenLastCalledWith('./api/sitemap.ts');

  const photos = exchange('/api/autos/one/fotos');
  await middleware(photos.request, photos.response, vi.fn());
  expect(photos.request.query).toMatchObject({ id: 'one', fotosOnly: '1' });
  expect(load).toHaveBeenLastCalledWith('./api/autos/[id].ts');
});

it('rejects malformed JSON and unknown API paths instead of serving SPA HTML', async () => {
  const load = vi.fn();
  const middleware = createDevApiMiddleware(load);
  const invalid = exchange('/api/login', '{bad');
  await middleware(invalid.request, invalid.response, vi.fn());
  expect(invalid.response.statusCode).toBe(400);
  const missing = exchange('/api/missing');
  await middleware(missing.request, missing.response, vi.fn());
  expect(missing.response.statusCode).toBe(404);
  expect(load).not.toHaveBeenCalled();
});


it.each(['/api/transcribe', '/api/upload'])('preserves binary request bytes for %s', async (path) => {
  const handler = vi.fn();
  const middleware = createDevApiMiddleware(vi.fn().mockResolvedValue({ default: handler }));
  const body = Buffer.from([0xff, 0x00, 0x91]);
  const { request, response } = exchange(path, body);
  request.headers['content-type'] = 'application/octet-stream';
  await middleware(request, response, vi.fn());
  expect(handler).toHaveBeenCalledOnce();
  expect(request.body).toEqual(body);
});
