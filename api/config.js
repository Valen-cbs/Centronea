import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { getAllConfig, updateConfig } from './_repositories/configRepository.js';
import { configUpdateSchema } from './_schemas/configSchemas.js';

export default createRouter({
  // GET: devolver configuración pública
  GET: apiHandler(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=86400');
    const config = await getAllConfig();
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
