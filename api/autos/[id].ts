import { invalidateByTag, waitUntil } from '@vercel/functions';
import { createRouter, apiHandler, HttpError } from '../_lib/apiHandler.ts';
import { isPublishedVehicle } from '../../shared/vehiclePublication.ts';
import { toPublicAuto, getAutoDetail, getAutoPhotoSnapshot, updateAuto, deleteAuto, restoreAuto, markAutoSold, unmarkAutoSold, permanentlyDeleteAuto, assignAutoOwner, updateAutoPhoto } from '../_services/autoService.ts';
import { autoUpdateSchema, autoIdQuerySchema, autoReadQuerySchema, autoActionQuerySchema, autoRepublishSchema, autoOwnerAssignmentSchema, autoPhotoUpdateSchema } from '../_schemas/autoSchemas.ts';
import { verifyToken } from '../_lib/auth.ts';
import { enforceRateLimit } from '../_lib/rateLimiter.ts';
import { withServerTiming } from '../_lib/serverTiming.ts';

export const config = { maxDuration: 300 };

const privateReadCache = 'no-store, no-cache, must-revalidate, max-age=0';
const privateWriteCache = 'no-store, no-cache, must-revalidate';

function refreshPublicVehicle(id: string) {
  if (process.env.VERCEL !== '1') return;
  waitUntil(invalidateByTag(['public-catalog', `public-auto-${id}`]).catch(error => {
    console.warn('No se pudo revalidar el catálogo en el CDN', error);
  }));
}

export default createRouter({
  // GET: Obtener detalle del auto o solo fotos
  GET: apiHandler({ query: autoReadQuerySchema }, async (req, res) => {
    const { id, fotosOnly } = req.query;
    let isAdmin = false;
    if (req.headers.authorization) {
      try {
        await verifyToken(req);
        isAdmin = true;
      } catch {
        throw new HttpError(401, 'No autorizado');
      }
    }

    if (!isAdmin) await enforceRateLimit(req, res, 'catalogRead');

    if (!isAdmin) res.setHeader('Vercel-Cache-Tag', `public-auto-${id}`);

    if (fotosOnly) {
      const snapshot = await getAutoPhotoSnapshot(id, isAdmin);
      if (snapshot === null) throw new HttpError(404, 'Vehículo no encontrado');
      res.setHeader('Cache-Control', isAdmin ? privateReadCache : 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
      return res.status(200).json(snapshot);
    }

    const auto = await getAutoDetail(id, isAdmin);
    if (!auto || (!isAdmin && !isPublishedVehicle(auto))) {
      throw new HttpError(404, 'Vehículo no encontrado');
    }

    res.setHeader('Cache-Control', isAdmin ? privateReadCache : 'public, max-age=0, s-maxage=60, stale-while-revalidate=86400');
    return res.status(200).json(isAdmin ? auto : toPublicAuto(auto));
  }),

  // POST: Cambios de sección y eliminación definitiva (Protegido)
  POST: apiHandler({ auth: true, query: autoActionQuerySchema }, async (req, res) => {
    const { id, action } = req.query;
    res.setHeader('Cache-Control', privateWriteCache);
    switch (action) {
      case 'assign-owner':
        return res.json(await assignAutoOwner(id, autoOwnerAssignmentSchema.parse(req.body)));
      case 'update-photo': {
        const receipt = await updateAutoPhoto(id, autoPhotoUpdateSchema.parse(req.body));
        refreshPublicVehicle(id);
        return res.json(receipt);
      }
      case 'restore':
        return res.json(await restoreAuto(id));
      case 'sell':
        return res.json(await markAutoSold(id));
      case 'unsell': {
        const { estado } = autoRepublishSchema.parse(req.body ?? {});
        return res.json(await unmarkAutoSold(id, estado));
      }
      case 'permanent-delete':
        return res.json(await permanentlyDeleteAuto(id));
    }
  }),

  // PUT: Actualizar vehículo (Protegido y validado)
  PUT: apiHandler({ auth: true, query: autoIdQuerySchema, body: autoUpdateSchema }, async (req, res) => {
    const { id } = req.query;
    res.setHeader('Cache-Control', privateWriteCache);
    const revision = req.headers['x-vehicle-revision'];
    if (revision !== undefined && (typeof revision !== 'string' || !revision.trim() || revision.length > 100)) {
      throw new HttpError(400, 'Revisión de vehículo inválida.');
    }
    const receipt = await withServerTiming(res, 'vehicle-save', measure => updateAuto(id, req.body, revision, measure));
    refreshPublicVehicle(id);
    return res.json(receipt);
  }),

  // DELETE: Eliminar vehículo (Protegido)
  DELETE: apiHandler({ auth: true, query: autoIdQuerySchema }, async (req, res) => {
    res.setHeader('Cache-Control', privateWriteCache);
    return res.json(await deleteAuto(req.query.id));
  }),
});
