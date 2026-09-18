import { autoIdQuerySchema } from '../../_schemas/autoSchemas.js';
import { createRouter, apiHandler, HttpError } from '../../_lib/apiHandler.js';
import { getFotosByAutoId } from '../../_repositories/autosRepository.js';

export default createRouter({
  // GET: Obtener fotos del auto
  GET: apiHandler({ query: autoIdQuerySchema }, async (req, res) => {
    const { id } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    const fotos = await getFotosByAutoId(id);
    if (fotos === null) throw new HttpError(404, 'Vehículo no encontrado');
    return res.status(200).json({ fotos });
  }),
});
