import { createRouter, apiHandler, HttpError } from '../_lib/apiHandler.ts';
import { toPublicAuto, getAutoDetail, getAutoPhotoSnapshot, updateAuto, deleteAuto, restoreAuto, markAutoSold, unmarkAutoSold, permanentlyDeleteAuto, assignAutoOwner, updateAutoPhoto } from '../_services/autoService.ts';
import { autoUpdateSchema, autoIdQuerySchema, autoOwnerAssignmentSchema, autoPhotoUpdateSchema } from '../_schemas/autoSchemas.ts';
import { verifyToken } from '../_lib/auth.ts';
import { enforceRateLimit } from '../_lib/rateLimiter.ts';

export const config = { maxDuration: 300 };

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

    if (!isAdmin) await enforceRateLimit(req, res, 'catalogRead');

    if (fotosOnly || action === 'fotos') {
      const snapshot = await getAutoPhotoSnapshot(id, isAdmin);
      if (snapshot === null) throw new HttpError(404, 'Vehículo no encontrado');
      if (isAdmin) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
      }
      return res.status(200).json(snapshot);
    }

    const auto = await getAutoDetail(id, isAdmin);
    if (!auto || (!isAdmin && (auto.deleted_at || auto.sold_at || auto.estado === 'Vendido'))) {
      throw new HttpError(404, 'Vehículo no encontrado');
    }

    if (isAdmin) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=86400');
    }
    return res.status(200).json(isAdmin ? auto : toPublicAuto(auto));
  }),

  // POST: Cambios de sección y eliminación definitiva (Protegido)
  POST: apiHandler({ auth: true, query: autoIdQuerySchema }, async (req, res) => {
    const { id, action } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    if (action === 'assign-owner') {
      const data = autoOwnerAssignmentSchema.parse(req.body);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.json(await assignAutoOwner(id, data));
    }
    if (action === 'update-photo') {
      const data = autoPhotoUpdateSchema.parse(req.body);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.json(await updateAutoPhoto(id, data));
    }
    if (action === 'restore') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.json(await restoreAuto(id));
    }
    const operations = { sell: markAutoSold, unsell: unmarkAutoSold, 'permanent-delete': permanentlyDeleteAuto };
    if (action === 'sell' || action === 'unsell' || action === 'permanent-delete') {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.json(await operations[action](id));
    }
    throw new HttpError(400, 'Acción no válida');
  }),

  // PUT: Actualizar vehículo (Protegido y validado)
  PUT: apiHandler({ auth: true, query: autoIdQuerySchema, body: autoUpdateSchema }, async (req, res) => {
    const { id } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    const revision = req.headers['x-vehicle-revision'];
    if (revision !== undefined && (typeof revision !== 'string' || !revision.trim() || revision.length > 100)) {
      throw new HttpError(400, 'Revisión de vehículo inválida.');
    }
    const started = performance.now();
    const receipt = revision === undefined ? await updateAuto(id, req.body) : await updateAuto(id, req.body, revision);
    res.setHeader('Server-Timing', `vehicle-save;dur=${Math.round(performance.now() - started)}`);
    return res.json(receipt);
  }),

  // DELETE: Eliminar vehículo (Protegido)
  DELETE: apiHandler({ auth: true, query: autoIdQuerySchema }, async (req, res) => {
    const { id } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.json(await deleteAuto(id));
  }),
});
