import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { getCatalog, createAuto, emptyTrash, purgeExpiredTrash, retryPendingMediaCleanup } from './_services/autoService.js';
import { verifyToken } from './_lib/auth.js';
import { HttpError } from './_lib/httpError.js';
import { autoQuerySchema, autoCreateSchema } from './_schemas/autoSchemas.js';

export default createRouter({
  GET: apiHandler({ query: autoQuerySchema }, async (req, res) => {
    // /api/maintenance se reescribe a esta función sin compartir la caché del catálogo.
    if (req.query.maintenance === '1') {
      if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
        throw new HttpError(401, 'No autorizado');
      }
      res.setHeader('Cache-Control', 'no-store');
      const purge = await purgeExpiredTrash(30);
      if (!purge.purged) await retryPendingMediaCleanup();
      return res.json(purge);
    }

    const isAdmin = req.query.photos === 'all' || req.query.trash === 'only';
    if (isAdmin) {
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    }
    const result = await getCatalog(req.query, isAdmin);
    if (!isAdmin) {
      const q = req.query;
      const isDefault = !q.query && (!q.estado || q.estado === 'Todos') &&
        (!q.sortBy || q.sortBy === 'price_desc') && (!q.page || q.page === 1) &&
        (!q.pageSize || q.pageSize === 12) && q.minPrice == null && q.maxPrice == null &&
        (!q.trash || q.trash === 'exclude');
      const sMaxAge = isDefault ? 120 : 60;
      res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=86400`);
    }
    return res.json(result);
  }),
  POST: apiHandler({ auth: true }, async (req, res) => {
    const action = req.query?.action;
    if (action === 'empty-trash') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.json(await emptyTrash());
    }
    if (action === 'purge-expired') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.json(await purgeExpiredTrash(30));
    }
    const body = autoCreateSchema.parse(req.body);
    return res.status(201).json(await createAuto(body));
  }),
});
