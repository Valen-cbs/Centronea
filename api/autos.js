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
      currency,
      photos,
    } = req.query;

    const isAdmin = photos === 'all';
    const clientRate = Number(req.query.rate) > 0 ? Number(req.query.rate) : null;

    const result = await getPaginatedCatalog(
      {
        query,
        estado,
        sortBy,
        page,
        pageSize,
        minPrice,
        maxPrice,
        currency,
      },
      isAdmin,
      clientRate
    );

    if (!isAdmin) {
      // Política RFC 9111 de Alto Rendimiento:
      // - Navegador: 60s en caché local (0ms en navegación atrás/adelante).
      // - Vercel Edge CDN: 2 min (120s) absorbe picos masivos de tráfico protegiendo a Neon.
      // - Revalidación en fondo (SWR): 24 horas (86400s) para respuesta perimetral inmediata (15ms) anulando cold-start de Neon.
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=86400');
    } else {
      // Admin: siempre datos en tiempo real sin caché intermedia
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    }

    return res.status(200).json(result);
  }),

  // POST: Crear vehículo (protegido con auth y validado con Zod)
  POST: apiHandler({ auth: true, body: autoCreateSchema }, async (req, res) => {
    const id = await createAuto(req.body);
    return res.status(201).json({ ok: true, id });
  }),
});
