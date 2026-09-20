import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { getCatalog, createAuto } from './_services/autoService.js';
import { verifyToken } from './_lib/auth.js';
import { HttpError } from './_lib/httpError.js';
import { autoQuerySchema, autoCreateSchema } from './_schemas/autoSchemas.js';

export default createRouter({
  GET: apiHandler({ query: autoQuerySchema }, async (req, res) => {
    const isAdmin = req.query.photos === 'all';
    if (isAdmin) {
      try { await verifyToken(req); } catch { throw new HttpError(401, 'No autorizado'); }
    }
    const result = await getCatalog(req.query, isAdmin);
    if (!isAdmin) {
      res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    }
    return res.json(result);
  }),
  POST: apiHandler({ auth: true, body: autoCreateSchema }, async (req, res) => {
    return res.status(201).json(await createAuto(req.body));
  }),
});
