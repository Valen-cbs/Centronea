import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { getPaginatedCatalog, createAuto } from './_repositories/autosRepository.js';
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
      isAdmin
    );

    if (!isAdmin) {
      // Caché en el Edge de Vercel: 60 seg de vida, 5 minutos de gracia de fondo
      res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
    }

    return res.status(200).json(result);
  }),

  // POST: Crear vehículo (protegido con auth y validado con Zod)
  POST: apiHandler({ auth: true, body: autoCreateSchema }, async (req, res) => {
    const id = await createAuto(req.body);
    return res.status(201).json({ ok: true, id });
  }),
});
