import { timingSafeEqual } from 'node:crypto';
import { createRouter, apiHandler, HttpError } from '../_lib/apiHandler.js';
import { retryPendingMediaCleanup } from '../_services/autoService.js';

function authorized(req) {
  const secret = process.env.CRON_SECRET;
  const supplied = req.headers?.authorization?.replace(/^Bearer\s+/i, '') || '';
  if (!secret || secret.length !== supplied.length) return false;
  return timingSafeEqual(Buffer.from(secret), Buffer.from(supplied));
}

export default createRouter({
  GET: apiHandler(async (req, res) => {
    if (!authorized(req)) throw new HttpError(401, 'No autorizado');
    return res.json(await retryPendingMediaCleanup());
  }),
});
