import { createRouter, apiHandler, HttpError } from '../_lib/apiHandler.js';
import { getAutoById, updateAuto, deleteAuto } from '../_repositories/autosRepository.js';
import { autoUpdateSchema } from '../_schemas/autoSchemas.js';

export default createRouter({
  // GET: Obtener detalle del auto
  GET: apiHandler(async (req, res) => {
    const { id } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    const auto = await getAutoById(id);
    if (!auto) {
      throw new HttpError(404, 'Vehículo no encontrado');
    }

    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=86400');
    return res.status(200).json(auto);
  }),

  // PUT: Actualizar vehículo (Protegido y validado)
  PUT: apiHandler({ auth: true, body: autoUpdateSchema }, async (req, res) => {
    const { id } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    await updateAuto(id, req.body);
    return res.status(200).json({ ok: true });
  }),

  // DELETE: Eliminar vehículo (Protegido)
  DELETE: apiHandler({ auth: true }, async (req, res) => {
    const { id } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    await deleteAuto(id);
    return res.status(200).json({ ok: true });
  }),
});
