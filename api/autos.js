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
      // Política RFC 9111 e ISO/IEC 25010 (Eficiencia de Desempeño):
      // - Navegador: 2 min en memoria local (0ms en navegación atrás/adelante).
      // - Vercel Edge CDN: 24 horas (86400s) de persistencia perimetral compartida.
      // - Revalidación en fondo: 7 días (604800s) para garantizar 0ms de cold-start percibido.
      res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=86400, stale-while-revalidate=604800');
    }

    return res.status(200).json(result);
  }),

  // POST: Crear vehículo (protegido con auth y validado con Zod)
  POST: apiHandler({ auth: true, body: autoCreateSchema }, async (req, res) => {
    const id = await createAuto(req.body);
    return res.status(201).json({ ok: true, id });
  }),
});
