import { autoIdQuerySchema } from '../../_schemas/autoSchemas.js';
import { createRouter, apiHandler, HttpError } from '../../_lib/apiHandler.js';
import { getAutoPhotos } from '../../_services/autoService.js';

export default createRouter({
  // GET: Obtener fotos del auto
  GET: apiHandler({ query: autoIdQuerySchema }, async (req, res) => {
    const { id } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    const fotos = await getAutoPhotos(id);
    if (fotos === null) throw new HttpError(404, 'Vehículo no encontrado');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=604800, stale-while-revalidate=604800');
    return res.status(200).json({ fotos });
  }),
});
