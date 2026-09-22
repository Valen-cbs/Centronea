import { createRouter, apiHandler, HttpError } from '../_lib/apiHandler.js';
import { getAutoDetail, updateAuto, deleteAuto } from '../_services/autoService.js';
import { autoUpdateSchema, autoIdQuerySchema } from '../_schemas/autoSchemas.js';

export default createRouter({
  // GET: Obtener detalle del auto
  GET: apiHandler({ query: autoIdQuerySchema }, async (req, res) => {
    const { id } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    const auto = await getAutoDetail(id);
    if (!auto) {
      throw new HttpError(404, 'Vehículo no encontrado');
    }

    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=86400, stale-while-revalidate=86400');
    return res.status(200).json(auto);
  }),

  // PUT: Actualizar vehículo (Protegido y validado)
  PUT: apiHandler({ auth: true, query: autoIdQuerySchema, body: autoUpdateSchema }, async (req, res) => {
    const { id } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.json(await updateAuto(id, req.body));
  }),

  // DELETE: Eliminar vehículo (Protegido)
  DELETE: apiHandler({ auth: true, query: autoIdQuerySchema }, async (req, res) => {
    const { id } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.json(await deleteAuto(id));
  }),
});
