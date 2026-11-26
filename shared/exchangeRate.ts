import { z } from 'zod';

export const EXCHANGE_RATE_KEY = 'usd_to_ars_rate';
export const exchangeRateSchema = z.union([
  z.number(),
  z.string().trim().regex(/^[+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i).transform(Number),
]).pipe(z.number().finite().positive());

export const exchangeRateReceiptSchema = z.object({
  ok: z.literal(true),
  value: exchangeRateSchema.optional(),
  revision: z.string().optional(),
  version: z.string().nullable(),
});
