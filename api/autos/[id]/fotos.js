import { createRouter, apiHandler, HttpError } from '../../_lib/apiHandler.js';
import { getFotosByAutoId } from '../../_repositories/autosRepository.js';

export default createRouter({
  // GET: Obtener fotos del auto
  GET: apiHandler(async (req, res) => {
    const { id } = req.query;
    if (!id) throw new HttpError(400, 'ID de vehículo requerido');

    const fotos = await getFotosByAutoId(id);
    return res.status(200).json({ fotos });
  }),
});
