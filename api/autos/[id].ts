import { z } from 'zod';
import { readAdminOperation } from '../_lib/adminOperation.ts';
import { invalidateByTag, waitUntil } from '@vercel/functions';
import { createRouter, apiHandler, HttpError } from '../_lib/apiHandler.ts';
import { isPublishedVehicle } from '../../shared/vehiclePublication.ts';
import { toPublicAuto, getAutoDetail, getAutoPhotoSnapshot, updateAuto, deleteAuto, restoreAuto, markAutoSold, unmarkAutoSold, permanentlyDeleteAuto, assignAutoOwner, updateAutoPhoto, restoreAutoPhoto } from '../_services/autoService.ts';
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
    const trashDate = action === 'restore' || action === 'permanent-delete'
      ? z.iso.datetime({ offset: true }).optional().parse(req.headers['x-trash-date'])
      : undefined;
    const operation = readAdminOperation(req.headers['x-admin-operation'], `${action}:${id}`, [req.body, trashDate]);
    if (operation) {
      if ((action === 'restore' || action === 'permanent-delete') && !trashDate) throw new HttpError(400, 'Falta verificar la entrada a papelera.');
      operation.trashDate = trashDate;
    }
    switch (action) {
      case 'assign-owner':
        return res.json(await assignAutoOwner(id, autoOwnerAssignmentSchema.parse(req.body), operation));
      case 'update-photo':
      case 'restore-photo': {
        const changePhoto = action === 'restore-photo' ? restoreAutoPhoto : updateAutoPhoto;
        const receipt = await changePhoto(id, autoPhotoUpdateSchema.parse(req.body), operation);
        refreshPublicVehicle(id);
        return res.json(receipt);
      }
      case 'restore':
        {
        const receipt = await restoreAuto(id, operation);
        refreshPublicVehicle(id);
        return res.json(receipt);
      }
      case 'sell':
        {
        const receipt = await markAutoSold(id, operation);
        refreshPublicVehicle(id);
        return res.json(receipt);
      }
      case 'unsell': {
        const { estado } = autoRepublishSchema.parse(req.body ?? {});
        const receipt = await unmarkAutoSold(id, estado, operation);
        refreshPublicVehicle(id);
        return res.json(receipt);
      }
      case 'permanent-delete':
        {
        const receipt = await permanentlyDeleteAuto(id, operation);
        refreshPublicVehicle(id);
        return res.json(receipt);
      }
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
    const operation = readAdminOperation(req.headers['x-admin-operation'], `edit:${id}`, [revision, req.body]);
    const receipt = await withServerTiming(res, 'vehicle-save', measure => updateAuto(id, req.body, revision, measure, operation));
    refreshPublicVehicle(id);
    return res.json(receipt);
  }),

  // DELETE: Eliminar vehículo (Protegido)
  DELETE: apiHandler({ auth: true, query: autoIdQuerySchema }, async (req, res) => {
    res.setHeader('Cache-Control', privateWriteCache);
    const { id } = req.query;
    const operation = readAdminOperation(req.headers['x-admin-operation'], `trash:${id}`, null);
    const receipt = await deleteAuto(id, operation);
    refreshPublicVehicle(id);
    return res.json(receipt);
  }),
});
