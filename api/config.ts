import { getPublicConfig, getAllAdminConfig, updateConfigValue } from './_services/configService.ts';
import { verifyToken } from './_lib/auth.ts';
import { HttpError } from './_lib/httpError.ts';
import { createRouter, apiHandler } from './_lib/apiHandler.ts';
import { configUpdateSchema } from './_schemas/configSchemas.ts';
import { getAdminInventorySummary } from './_repositories/autosRepository.ts';
import { getAdminAnalytics, getAdminAnalyticsDay } from './_services/adminAnalyticsService.ts';
import { aiAdminAction } from './_schemas/aiAdminSchemas.ts';

export const config = { maxDuration: 60 };

export default createRouter({
  // GET: devolver configuración pública
  GET: apiHandler(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const isAdmin = req.query?.scope === 'admin';
    if (isAdmin) {
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
      res.setHeader('Cache-Control', 'private, no-store');
      if (req.query?.view === 'overview') return res.status(200).json(await getAdminInventorySummary());
      if (req.query?.view === 'analytics') return res.status(200).json(await getAdminAnalytics());
      if (req.query?.view === 'analytics-day') return res.status(200).json(await getAdminAnalyticsDay(req.query?.date, req.query?.end));
      if (req.query?.view === 'ai-models') {
        const { listProviderModels } = await import('./_services/aiModelRegistry.ts');
        return res.json(await Promise.all(['google', 'groq'].map(provider => listProviderModels(provider as 'google' | 'groq', req.query?.refresh === '1'))));
      }
      if (req.query?.view === 'ai-policy' || req.query?.view === 'ai-usage' || req.query?.view === 'ai-report') {
        const data = await import('./_repositories/aiOperationsRepository.ts');
        return res.json(await (req.query.view === 'ai-policy' ? data.getPolicyRevision()
          : req.query.view === 'ai-usage' ? data.listAiUsage() : data.getCatalogReport()));
      }
    }
    const config = await (isAdmin ? getAllAdminConfig() : getPublicConfig());
    if (!isAdmin) {
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=86400');
    }
    return res.status(200).json(config);
  }),

  POST: apiHandler({ auth: true, body: aiAdminAction, rateLimit: 'parseCar' }, async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    const body = req.body;
    if (body.action === 'run-catalog-review') {
      const { runCatalogReview } = await import('./_services/aiCatalogService.ts');
      return res.json(await runCatalogReview());
    }
    const { saveAiPolicy, restoreAiPolicy } = await import('./_services/aiPolicyService.ts');
    return res.json(await (body.action === 'save-ai-policy' ? saveAiPolicy(body.revision, body.policy) : restoreAiPolicy(body.revision)));
  }),

  // PUT: actualizar un valor (protegido y validado con Zod)
  PUT: apiHandler({ auth: true, body: configUpdateSchema }, async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const { clave, valor } = req.body;
    const version = await updateConfigValue(clave, valor);
    return res.status(200).json({ ok: true, ...(version === undefined ? {} : { version }) });
  }),
});
