import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { getPaginatedCatalog, createAuto } from './_repositories/autosRepository.js';
import { getConfigValue } from './_repositories/configRepository.js';
import { autoQuerySchema, autoCreateSchema } from './_schemas/autoSchemas.js';

export default createRouter({
  // GET: Catálogo público o listado admin
  GET: apiHandler({ query: autoQuerySchema }, async (req, res) => {
    const {
      query,
      estado,
      sortBy,
      page,
      pageSize,
      minPrice,
      maxPrice,
      photos,
    } = req.query;

    const isAdmin = photos === 'all';
    const rawRate = await getConfigValue('usd_to_ars_rate', 1450);
    const rate = Number.isFinite(Number(rawRate)) && Number(rawRate) > 0 ? Number(rawRate) : 1450;

    const result = await getPaginatedCatalog(
      {
        query,
        estado,
        sortBy,
        page,
        pageSize,
        minPrice,
        maxPrice,
      },
      isAdmin,
      rate
    );

    if (!isAdmin) {
      // Caché dual (Navegador 15s, Edge CDN 60s, revalidación en segundo plano 24h)
      res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=60, stale-while-revalidate=86400');
    }

    return res.status(200).json(result);
  }),

  // POST: Crear vehículo (protegido con auth y validado con Zod)
  POST: apiHandler({ auth: true, body: autoCreateSchema }, async (req, res) => {
    const id = await createAuto(req.body);
    return res.status(201).json({ ok: true, id });
  }),
});
