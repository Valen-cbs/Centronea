import { EXCHANGE_RATE_KEY, exchangeRateSchema } from '../shared/exchangeRate.ts';
import { readAdminOperation } from './_lib/adminOperation.ts';
import { publicCacheTags, refreshPublicCache } from './_lib/publicCache.ts';
import { adminOperationTimestamp } from '../shared/adminOperationLifetime.ts';
import { getPublicConfig, getAllAdminConfig, updateConfigValue, updateExchangeRate, isPublicConfigKey } from './_services/configService.ts';
import { verifyToken } from './_lib/auth.ts';
import { HttpError } from './_lib/httpError.ts';
import { createRouter, apiHandler } from './_lib/apiHandler.ts';
import { adminSettingKeySchema, configRevisionSchema, configUpdateSchema } from './_schemas/configSchemas.ts';
import { getConfigSetting } from './_repositories/configRepository.ts';
import { withServerTiming } from './_lib/serverTiming.ts';
import { getAdminInventorySummary } from './_repositories/autosRepository.ts';
import { getAdminAnalytics, getAdminAnalyticsDay } from './_services/adminAnalyticsService.ts';
import { aiAdminAction } from './_schemas/aiAdminSchemas.ts';
import { getPolicyRevision, listAiUsage, getCatalogReport } from './_repositories/aiOperationsRepository.ts';
import { listProviderModels } from './_services/aiModelRegistry.ts';
import { runCatalogReview } from './_services/aiCatalogService.ts';
import { saveAiPolicy, restoreAiPolicy } from './_services/aiPolicyService.ts';

export const config = { maxDuration: 60 };

export default createRouter({
  // GET: devolver configuración pública
  GET: apiHandler(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const isAdmin = req.query?.scope === 'admin';
    if (isAdmin) {
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
      res.setHeader('Cache-Control', 'private, no-store');
      if (req.query?.view === 'exchange-rate') {
        const config = await getAllAdminConfig();
        const value = config[EXCHANGE_RATE_KEY] ?? null;
        return res.json({ value, revision: value === null ? 'missing' : config.usd_to_ars_revision, version: config.catalog_version ?? null });
      }
      if (req.query?.view === 'setting') return res.json(await getConfigSetting(adminSettingKeySchema.parse(req.query.key)));
      if (req.query?.view === 'overview') return res.status(200).json(await getAdminInventorySummary());
      if (req.query?.view === 'analytics') return res.status(200).json(await getAdminAnalytics());
      if (req.query?.view === 'analytics-day') return res.status(200).json(await getAdminAnalyticsDay(req.query?.date, req.query?.end));
      if (req.query?.view === 'ai-models') {
        const refresh = req.query.refresh === '1';
        return res.json(await Promise.all([listProviderModels('google', true), listProviderModels('groq', refresh)]));
      }
      if (req.query?.view === 'ai-policy') return res.json(await getPolicyRevision());
      if (req.query?.view === 'ai-usage') return res.json(await listAiUsage());
      if (req.query?.view === 'ai-report') return res.json(await getCatalogReport());
    }
    const config = await (isAdmin ? getAllAdminConfig() : withServerTiming(res, 'config-origin', getPublicConfig));
    if (!isAdmin) {
      res.setHeader('Vercel-Cache-Tag', publicCacheTags.config);
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=86400');
    }
    return res.status(200).json(config);
  }),

  POST: apiHandler({ auth: true, body: aiAdminAction, rateLimit: 'parseCar' }, async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const body = req.body;
    if (body.action === 'run-catalog-review') {
      return res.json(await runCatalogReview());
    }
    return res.json(await (body.action === 'save-ai-policy' ? saveAiPolicy(body.revision, body.policy) : restoreAiPolicy(body.revision)));
  }),

  // PUT: actualizar un valor (protegido y validado con Zod)
  PUT: apiHandler({ auth: true, body: configUpdateSchema }, async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const { clave, valor } = req.body;
    if (clave === EXCHANGE_RATE_KEY && req.headers['x-admin-operation'] !== undefined) {
      const expected = configRevisionSchema.optional().parse(req.headers['x-exchange-rate-revision']) ?? null;
      const value = exchangeRateSchema.parse(valor);
      const operation = readAdminOperation(req.headers['x-admin-operation'], clave, [value, expected]);
      if (operation) {
        if (expected === null && adminOperationTimestamp(operation.id) !== undefined) throw new HttpError(400, 'Falta verificar la revisión de la cotización.');
        const receipt = await updateExchangeRate(value, expected, operation);
        refreshPublicCache(publicCacheTags.config, publicCacheTags.catalog);
        return res.json(receipt);
      }
    }
    const expected = clave === EXCHANGE_RATE_KEY ? null : configRevisionSchema.optional().parse(req.headers['x-config-revision']) ?? null;
    const { changed, ...receipt } = await updateConfigValue(clave, valor, expected);
    if (changed && clave === EXCHANGE_RATE_KEY) refreshPublicCache(publicCacheTags.config, publicCacheTags.catalog);
    else if (changed && isPublicConfigKey(clave)) refreshPublicCache(publicCacheTags.config);
    return res.status(200).json({ ok: true, ...receipt });
  }),
});
