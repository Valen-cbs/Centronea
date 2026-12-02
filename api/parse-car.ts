import { createRouter, apiHandler } from './_lib/apiHandler.ts';
import { withServerTiming } from './_lib/serverTiming.ts';
import { parseRequestSchema } from './_schemas/carParsingSchemas.ts';
import { parseCarInstruction } from './_services/carParsingService.ts';

export const config = { maxDuration: 30 };
export default createRouter({
  POST: apiHandler({ auth: true, body: parseRequestSchema, rateLimit: 'parseCar' }, async (req, res) => {
    const result = await withServerTiming(res, 'parse-car', () => parseCarInstruction(req.body));
    return res.json({ result });
  }),
});
