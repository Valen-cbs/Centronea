import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { parseRequestSchema } from './_schemas/carParsingSchemas.js';
import { parseCarInstruction } from './_services/carParsingService.js';

export const config = { maxDuration: 30 };
export default createRouter({
  POST: apiHandler({ auth: true, body: parseRequestSchema, rateLimit: 'parseCar' }, async (req, res) => {
    const result = await parseCarInstruction(req.body);
    return res.json({ result });
  }),
});
