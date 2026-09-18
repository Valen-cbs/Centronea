import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { enforceRateLimit } from './_lib/rateLimiter.js';
import { parseRequestSchema } from './_schemas/carParsingSchemas.js';
import { parseCarInstruction } from './_services/carParsingService.js';

export const config = { maxDuration: 30 };
export default createRouter({
  POST: apiHandler({ auth: true, body: parseRequestSchema }, async (req, res) => {
    await enforceRateLimit(req, res, 'parseCar');
    const result = await parseCarInstruction(req.body);
    return res.json({ result });
  }),
});
