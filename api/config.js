import { getPublicConfig, getAllAdminConfig, updateConfigValue } from './_services/configService.js';
import { verifyToken } from './_lib/auth.js';
import { HttpError } from './_lib/httpError.js';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { configUpdateSchema } from './_schemas/configSchemas.js';

export default createRouter({
  // GET: devolver configuración pública
  GET: apiHandler(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const isAdmin = req.query?.scope === 'admin';
    if (isAdmin) {
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
    }
    const config = await (isAdmin ? getAllAdminConfig() : getPublicConfig());
    if (!isAdmin) {
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=604800');
    }
    return res.status(200).json(config);
  }),

  // PUT: actualizar un valor (protegido y validado con Zod)
  PUT: apiHandler({ auth: true, body: configUpdateSchema }, async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const { clave, valor } = req.body;
    await updateConfigValue(clave, valor);
    return res.status(200).json({ ok: true });
  }),
});
