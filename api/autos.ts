import { z } from 'zod';
import { trashTargetsSchema } from '../shared/vehicleCommands.ts';
import { readAdminOperation } from './_lib/adminOperation.ts';
import { pruneAdminOperationReceipts } from './_repositories/adminOperationRepository.ts';
import { publicCacheTags, publishedVehicleTags, refreshPublicCache, revalidatePublicCache } from './_lib/publicCache.ts';
import { randomUUID } from 'node:crypto';
import { DEFAULT_PAGE_SIZE } from '../shared/constants.ts';
import { waitUntil } from '@vercel/functions';
import { createRouter, apiHandler } from './_lib/apiHandler.ts';
import { getCatalog, getUnassignedAutos, createAuto, emptyTrash, purgeExpiredTrash } from './_services/autoService.ts';
import { processPendingFlyerJobs } from './_services/flyerAnalysisService.ts';
import { verifyToken } from './_lib/auth.ts';
import { HttpError } from './_lib/httpError.ts';
import { autoQuerySchema, autoCreateSchema } from './_schemas/autoSchemas.ts';
import { carIdSchema } from '../shared/carSchemas.ts';
import { enforceRateLimit } from './_lib/rateLimiter.ts';
import { withServerTiming } from './_lib/serverTiming.ts';
import { pruneChatLogs } from './_repositories/chatLogsRepository.ts';
import { pruneAiUsage } from './_repositories/aiOperationsRepository.ts';
import { runWeeklyCatalogReview } from './_services/aiCatalogService.ts';
import { relocateLegacyVehiclePhotos } from './_services/photoRelocationService.ts';

export const config = { maxDuration: 300 };

export default createRouter({
  GET: apiHandler(async (req, res) => {
    if (req.query?.action === 'unassigned') {
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
      const data = await withServerTiming(res, 'owner-queue-read', getUnassignedAutos);
      return res.json({ data });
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
      const chatRetention = pruneChatLogs().catch((error: unknown) => {
        console.error('[maintenance] Falló la retención del registro de chat:', error instanceof Error ? error.message : 'Error desconocido');
      });
      const receiptRetention = pruneAdminOperationReceipts().catch((error: unknown) => {
        console.error('[maintenance] Falló la retención de operaciones administrativas:', error instanceof Error ? error.message : 'Error desconocido');
      });
      const aiMaintenance = Promise.allSettled([
        pruneAiUsage(),
        runWeeklyCatalogReview(),
      ]).then(results => {
        if (results.some(result => result.status === 'rejected')) {
          console.warn('[maintenance] No se completó el mantenimiento de IA.');
        }
      });
      const photoRelocation = relocateLegacyVehiclePhotos().then(async ({ movedIds, failures, timedOut }) => {
        if (movedIds.length || failures || timedOut) {
          console.info('[maintenance] Reubicación de fotos:', { moved: movedIds.length, failures, timedOut });
        }
        if (movedIds.length) await revalidatePublicCache(...publishedVehicleTags(movedIds));
      }).catch(error => {
        console.error('[maintenance] No se completó la reubicación de fotos:', error instanceof Error ? error.name : 'unknown');
      });
      try { waitUntil(Promise.all([flyers, chatRetention, receiptRetention, aiMaintenance, photoRelocation])); } catch { /* El servidor local deja completar la promesa. */ }
      console.info('[maintenance] Papelera depurada:', { retentionDays: 30, purged: purge.purged });
      return res.json(purge);
    }

    const rawQuery = req.query || {};
    const query = autoQuerySchema.parse(rawQuery);
    const canonicalCatalog = Object.keys(rawQuery).every(key => key === 'rate');
    const legacyRate = Object.hasOwn(rawQuery, 'rate');
    const isAdmin = query.inventory === 'all' || query.photos === 'all' || query.trash === 'only' || query.sold === 'only';
    if (isAdmin) {
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    }
    if (!isAdmin && (!canonicalCatalog || legacyRate)) await enforceRateLimit(req, res, 'catalogRead');
    // El stock completo cabe holgadamente en una respuesta. Una URL compartida
    // por todos los visitantes evita consultas por cada filtro y cada página.
    const started = performance.now();
    const result = await getCatalog(canonicalCatalog ? { ...query, completePublicCatalog: true } : query, isAdmin);
    if (isAdmin) res.setHeader('Server-Timing', `inventory-read;dur=${Math.round(performance.now() - started)}`);
    if (!isAdmin && !legacyRate) {
      const q = query;
      const isDefault = !q.query && !q.tipo_vehiculo && (!q.estado || q.estado === 'Todos') &&
        (!q.sortBy || q.sortBy === 'price_desc') && (!q.page || q.page === 1) &&
        (!q.pageSize || q.pageSize === DEFAULT_PAGE_SIZE) && q.minPrice == null && q.maxPrice == null &&
        (!q.trash || q.trash === 'exclude') && (!q.sold || q.sold === 'exclude');
      res.setHeader('Vercel-Cache-Tag', publicCacheTags.catalog);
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
    if (action === 'allocate-id') {
      return res.json({ id: randomUUID() });
    }
    if (action === 'empty-trash') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const targets = req.body == null ? undefined : z.object({ targets: trashTargetsSchema }).strict().parse(req.body).targets;
      const operation = readAdminOperation(req.headers['x-admin-operation'], 'empty-trash', targets);
      if (operation && !targets) throw new HttpError(400, 'Falta el conjunto confirmado de vehículos.');
      return res.json(await emptyTrash(targets, operation));
    }
    if (action === 'purge-expired') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.json(await purgeExpiredTrash(30));
    }
    if (action !== undefined) throw new HttpError(400, 'Acción no válida');
    const body = autoCreateSchema.parse(req.body);
    const idempotencyKey = req.headers['idempotency-key'];
    const requestId = idempotencyKey === undefined ? undefined : carIdSchema.parse(idempotencyKey);
    const operation = readAdminOperation(req.headers['x-admin-operation'], 'create', [requestId, body]);
    if (operation && !requestId) throw new HttpError(400, 'Falta el identificador del vehículo.');
    const receipt = await withServerTiming(res, 'vehicle-save', measure => createAuto(body, requestId, measure, operation));
    refreshPublicCache(...publishedVehicleTags(receipt.id ? [receipt.id] : [], { publicationChanged: true }));
    return res.status(201).json(receipt);
  }),
});
