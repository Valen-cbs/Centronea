import { createRouter, apiHandler } from './lib/apiHandler.js';
import { getAllConfig, updateConfig } from './repositories/configRepository.js';
import { configUpdateSchema } from './schemas/configSchemas.js';

export default createRouter({
  // GET: devolver configuración pública
  GET: apiHandler(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const config = await getAllConfig();
    return res.status(200).json(config);
  }),

  // PUT: actualizar un valor (protegido y validado con Zod)
  PUT: apiHandler({ auth: true, body: configUpdateSchema }, async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const { clave, valor } = req.body;
    await updateConfig(clave, valor);
    return res.status(200).json({ ok: true });
  }),
});
