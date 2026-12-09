import { EXCHANGE_RATE_KEY, exchangeRateSchema } from '../../shared/exchangeRate.ts';
import { MIX_CONFIG_KEY, isCatalogMix } from '../../shared/catalogMix.ts';
import { z } from 'zod';
import { carIdSchema } from '../../shared/carSchemas.ts';

export type ConfigCommand = z.output<typeof configUpdateSchema>;

const slotCarsSchema = z.array(z.object({ id: carIdSchema }).passthrough()).max(5).optional();

const carouselSchema = z.object({
  initialCars: z.array(z.object({ id: carIdSchema }).passthrough()).max(5)
    .refine(cars => cars.length === 0 || cars.length >= 3, 'Seleccioná entre 3 y 5 autos.'),
  cycle1Cars: slotCarsSchema,
  cycle2Cars: slotCarsSchema,
  cycle3Cars: slotCarsSchema,
  savedAt: z.number().nonnegative().nullable().optional(),
  intervalHours: z.literal(6).optional(), resetHours: z.literal(24).optional(),
  maxCycles: z.literal(4).optional(), carsPerCycle: z.literal(5).optional(),
  peakHourStart: z.literal(12).optional(), peakHourEnd: z.literal(18).optional(),
  cycleOverride: z.number().int().min(0).max(3).nullable().optional(),
});
export const adminSettingKeySchema = z.enum([MIX_CONFIG_KEY, 'centronea_carousel_config', 'agent_business_guide', 'whatsapp_phone']);
export const configRevisionSchema = z.string().regex(/^(?:\d{1,19}|missing)$/);
export const configUpdateSchema = z.object({
  clave: z.union([adminSettingKeySchema, z.literal(EXCHANGE_RATE_KEY)]),
  valor: z.union([z.string().trim().min(1).max(100000), z.number().finite()]),
}).superRefine(({ clave, valor }, ctx) => {
  let valid = true;
  if (clave === EXCHANGE_RATE_KEY) valid = exchangeRateSchema.safeParse(valor).success;
  if (clave === 'agent_business_guide') valid = typeof valor === 'string' && valor.length <= 20000;
  if (clave === MIX_CONFIG_KEY) {
    try { valid = isCatalogMix(JSON.parse(String(valor))); } catch { valid = false; }
  }
  if (clave === 'whatsapp_phone') valid = typeof valor === 'string' && /^\+?[0-9]{8,20}$/.test(valor.trim());
  if (clave === 'centronea_carousel_config') {
    try { valid = carouselSchema.safeParse(JSON.parse(String(valor))).success; } catch { valid = false; }
  }
  if (!valid) ctx.addIssue({ code: 'custom', path: ['valor'], message: `Valor inválido para ${clave}.` });
});
