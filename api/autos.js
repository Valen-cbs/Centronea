import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { getCatalog, createAuto } from './_services/autoService.js';
import { verifyToken } from './_lib/auth.js';
import { HttpError } from './_lib/httpError.js';
import { autoQuerySchema, autoCreateSchema } from './_schemas/autoSchemas.js';

export default createRouter({
  GET: apiHandler({ query: autoQuerySchema }, async (req, res) => {
    const isAdmin = req.query.photos === 'all';
    if (isAdmin) {
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
    }
    const result = await getCatalog(req.query, isAdmin);
    if (!isAdmin) {
      const q = req.query;
      const isDefault = !q.query && (!q.estado || q.estado === 'Todos') &&
        (!q.sortBy || q.sortBy === 'price_desc') && (!q.page || q.page === 1) &&
        (!q.pageSize || q.pageSize === 12) && q.minPrice == null && q.maxPrice == null;
      const maxAge = isDefault ? 60 : 30;
      const sMaxAge = isDefault ? 180 : 60;
      const swr = isDefault ? 86400 : 3600;
      res.setHeader('Cache-Control', `public, max-age=${maxAge}, s-maxage=${sMaxAge}, stale-while-revalidate=${swr}`);
    }
    return res.json(result);
  }),
  POST: apiHandler({ auth: true, body: autoCreateSchema }, async (req, res) => {
    return res.status(201).json(await createAuto(req.body));
  }),
});
