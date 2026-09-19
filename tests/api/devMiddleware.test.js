import { Readable } from 'node:stream';
import { expect, it, vi } from 'vitest';
import { createDevApiMiddleware } from '../../api/_lib/devMiddleware.js';
function req(url, body) {const stream=Readable.from(body ? [Buffer.from(body)] : []);return Object.assign(stream,{url,method:body?'POST':'GET'});}
function res() {return {headers:{},setHeader(key,val){this.headers[key]=val;},end(data){this.body=data;}};}
it('routes the sitemap alias and dynamic vehicle paths', async () => {
  const handler=vi.fn();const load=vi.fn().mockResolvedValue({default:handler});const middleware=createDevApiMiddleware(load);
  await middleware(req('/sitemap.xml'),res(),vi.fn());expect(load).toHaveBeenLastCalledWith('./api/sitemap.js');
  const request=req('/api/autos/one/fotos');await middleware(request,res(),vi.fn());expect(request.query.id).toBe('one');
  expect(load).toHaveBeenLastCalledWith('./api/autos/[id]/fotos.js');
  await middleware(req('/api/maintenance/media-cleanup'),res(),vi.fn());
  expect(load).toHaveBeenLastCalledWith('./api/maintenance/media-cleanup.js');
});
it('rejects malformed JSON and unknown API paths instead of serving SPA HTML', async () => {
  const load=vi.fn();const middleware=createDevApiMiddleware(load);
  const invalid=res();await middleware(req('/api/login','{bad'),invalid,vi.fn());expect(invalid.statusCode).toBe(400);
  const missing=res();await middleware(req('/api/missing'),missing,vi.fn());expect(missing.statusCode).toBe(404);
  expect(load).not.toHaveBeenCalled();
});
