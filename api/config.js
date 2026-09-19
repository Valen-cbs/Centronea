import { getPublicConfig } from './_services/configService.js';
import { verifyToken } from './_lib/auth.js';
import { HttpError } from './_lib/httpError.js';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { getAllConfig, updateConfig } from './_repositories/configRepository.js';
import { configUpdateSchema } from './_schemas/configSchemas.js';

export default createRouter({
  // GET: devolver configuración pública
  GET: apiHandler(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const isAdmin = req.query?.scope === 'admin';
    if (isAdmin) {
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
    }
    const config = await (isAdmin ? getAllConfig() : getPublicConfig());
    if (!isAdmin) {
      res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60');
    }
    return res.status(200).json(config);
  }),

  // PUT: actualizar un valor (protegido y validado con Zod)
  PUT: apiHandler({ auth: true, body: configUpdateSchema }, async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const { clave, valor } = req.body;
    await updateConfig(clave, valor);
    return res.status(200).json({ ok: true });
  }),
});
