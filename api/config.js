import { getPublicConfig, getAllAdminConfig, updateConfigValue } from './_services/configService.ts';
import { verifyToken } from './_lib/auth.ts';
import { HttpError } from './_lib/httpError.ts';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { configUpdateSchema } from './_schemas/configSchemas.ts';
import { getAdminInventorySummary } from './_repositories/autosRepository.js';
import { getAdminAnalytics, getAdminAnalyticsDay } from './_services/adminAnalyticsService.js';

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
    }
    const config = await (isAdmin ? getAllAdminConfig() : getPublicConfig());
    if (!isAdmin) {
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=86400');
    }
    return res.status(200).json(config);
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
