import { DEFAULT_PAGE_SIZE } from '../shared/constants.js';
import { waitUntil } from '@vercel/functions';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { getCatalog, getUnassignedAutos, createAuto, emptyTrash, purgeExpiredTrash } from './_services/autoService.js';
import { processPendingFlyerJobs } from './_services/flyerAnalysisService.js';
import { verifyToken } from './_lib/auth.js';
import { HttpError } from './_lib/httpError.js';
import { autoQuerySchema, autoCreateSchema } from './_schemas/autoSchemas.js';
import { enforceRateLimit } from './_lib/rateLimiter.js';

export const config = { maxDuration: 300 };

export default createRouter({
  GET: apiHandler(async (req, res) => {
    if (req.query?.action === 'unassigned') {
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
      return res.json({ data: await getUnassignedAutos() });
    }
    // URL fija exclusiva del cron diario; el catálogo público conserva su caché.
    if (req.query?.action === 'maintenance') {
      res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
      if (req.method !== 'GET') throw new HttpError(405, 'Método no permitido');
      const secret = process.env.CRON_SECRET;
      if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
        throw new HttpError(401, 'No autorizado');
      }
      const purge = await purgeExpiredTrash(30);
      // La purga SQL ya terminó. R2 y los flyers continúan con respaldo durable
      // sin demorar ni ocultar el resultado del mantenimiento de la papelera.
      const flyers = processPendingFlyerJobs(10).catch(error => {
        console.error('[maintenance] No se completó el análisis de flyers:', error.message);
      });
      try { waitUntil(flyers); } catch { /* El servidor local deja completar la promesa. */ }
      console.info('[maintenance] Papelera depurada:', { retentionDays: 30, purged: purge.purged });
      return res.json(purge);
    }

    const rawQuery = req.query || {};
    req.query = autoQuerySchema.parse(req.query || {});
    const canonicalCatalog = Object.keys(rawQuery).every(key => !(key in req.query));
    const isAdmin = req.query.inventory === 'all' || req.query.photos === 'all' || req.query.trash === 'only' || req.query.sold === 'only';
    if (isAdmin) {
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    }
    if (!isAdmin && !canonicalCatalog) await enforceRateLimit(req, res, 'catalogRead');
    // El stock completo cabe holgadamente en una respuesta. Una URL compartida
    // por todos los visitantes evita consultas por cada filtro y cada página.
    const result = await getCatalog(canonicalCatalog ? { ...req.query, pageSize: 100 } : req.query, isAdmin);
    if (!isAdmin) {
      const q = req.query;
      const isDefault = !q.query && !q.tipo_vehiculo && (!q.estado || q.estado === 'Todos') &&
        (!q.sortBy || q.sortBy === 'price_desc') && (!q.page || q.page === 1) &&
        (!q.pageSize || q.pageSize === DEFAULT_PAGE_SIZE) && q.minPrice == null && q.maxPrice == null &&
        (!q.trash || q.trash === 'exclude') && (!q.sold || q.sold === 'exclude');
      const sMaxAge = isDefault ? 120 : 60;
      res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${sMaxAge}, stale-while-revalidate=86400`);
    }
    // Conservar la primera página para clientes ya abiertos con el bundle
    // anterior; el cliente actual guarda catalogData y pagina localmente.
    return res.json(canonicalCatalog ? {
      ...result, data: result.data.slice(0, DEFAULT_PAGE_SIZE), catalogData: result.data,
    } : result);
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
    if (action !== undefined) throw new HttpError(400, 'Acción no válida');
    const body = autoCreateSchema.parse(req.body);
    return res.status(201).json(await createAuto(body));
  }),
});
