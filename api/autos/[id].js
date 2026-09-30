import { createRouter, apiHandler, HttpError } from '../_lib/apiHandler.js';
import { getAutoDetail, getAutoPhotos, updateAuto, deleteAuto, restoreAuto } from '../_services/autoService.js';
import { autoUpdateSchema, autoIdQuerySchema } from '../_schemas/autoSchemas.js';
import { verifyToken } from '../_lib/auth.js';

export default createRouter({
  // GET: Obtener detalle del auto o solo fotos
  GET: apiHandler({ query: autoIdQuerySchema }, async (req, res) => {
    const { id, fotosOnly, action } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    let isAdmin = false;
    if (req.headers.authorization) {
      try {
        await verifyToken(req);
        isAdmin = true;
      } catch {}
    }

    if (fotosOnly || action === 'fotos') {
      const fotos = await getAutoPhotos(id);
      if (fotos === null) throw new HttpError(404, 'Vehículo no encontrado');
      if (isAdmin) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
      }
      return res.status(200).json({ fotos });
    }

    const auto = await getAutoDetail(id, isAdmin);
    if (!auto || (auto.deleted_at && !isAdmin)) {
      throw new HttpError(404, 'Vehículo no encontrado');
    }

    if (isAdmin) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=86400');
    }
    return res.status(200).json(auto);
  }),

  // POST: Restaurar vehículo desde la papelera (Protegido)
  POST: apiHandler({ auth: true, query: autoIdQuerySchema }, async (req, res) => {
    const { id, action } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    if (action === 'restore') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.json(await restoreAuto(id));
    }
    throw new HttpError(400, 'Acción no válida');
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
