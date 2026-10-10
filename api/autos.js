import { DEFAULT_PAGE_SIZE } from '../shared/constants.js';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { getCatalog, createAuto, emptyTrash, purgeExpiredTrash, retryPendingMediaCleanup } from './_services/autoService.js';
import { processPendingFlyerJobs } from './_services/flyerAnalysisService.js';
import { verifyToken } from './_lib/auth.js';
import { HttpError } from './_lib/httpError.js';
import { autoQuerySchema, autoCreateSchema } from './_schemas/autoSchemas.js';

export default createRouter({
  GET: apiHandler({ query: autoQuerySchema }, async (req, res) => {
    // Tarea matutina programada diaria de Vercel Cron (0 10 * * * = 07:00 AM ART)
    if (req.headers['x-vercel-cron']) {
      const purge = await purgeExpiredTrash(30);
      if (!purge.purged) await retryPendingMediaCleanup();
      await processPendingFlyerJobs(10).catch(() => {});
    }

    const isAdmin = req.query.photos === 'all' || req.query.trash === 'only' || req.query.sold === 'only';
    if (isAdmin) {
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    }
    const result = await getCatalog(req.query, isAdmin);
    if (!isAdmin) {
      const q = req.query;
      const isDefault = !q.query && !q.tipo_vehiculo && (!q.estado || q.estado === 'Todos') &&
        (!q.sortBy || q.sortBy === 'price_desc') && (!q.page || q.page === 1) &&
        (!q.pageSize || q.pageSize === DEFAULT_PAGE_SIZE) && q.minPrice == null && q.maxPrice == null &&
        (!q.trash || q.trash === 'exclude') && (!q.sold || q.sold === 'exclude');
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
