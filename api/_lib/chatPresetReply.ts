import { z } from 'zod';
import { generalChatQuestions, vehicleChatQuestion, vehicleChatQuestionPrefixes } from '../../shared/chatQuestions.ts';
import type { VehicleChatQuestion } from '../../shared/chatQuestions.ts';
import { sanitizePromptText } from './agentPrompt.ts';
import type { AgentPromptVehicle } from './agentPrompt.ts';
import { formatChatPrices } from './chatStockReply.ts';

export const CHAT_PRESET_CONFIG_KEY = 'agent_chat_replies';

const reply = z.string().trim().min(1).max(1500);
const repliesSchema = z.object({
  stock: reply, stockEmpty: reply, stockNoHighlights: reply, stockFollowUp: reply,
  financing: reply, warranty: reply, tradeIn: reply,
  vehiclePriceUnavailable: reply, vehicleFinancing: reply, vehicleFinancingPublished: reply,
  vehicleTradeIn: reply, vehicleVisit: reply, vehicleWarranty: reply, vehicleUnavailable: reply,
});
export type ChatPresetReplies = z.output<typeof repliesSchema>;

export function parseChatPresetReplies(value: string | null) {
  if (!value) return null;
  try { return repliesSchema.safeParse(JSON.parse(value)).data ?? null; } catch { return null; }
}

export function normalizeOpening(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/^[¿¡\s]+|[.!?\s]+$/g, '').replace(/\s+/g, ' ');
}

const stockQuestions = /^(?:que (?:autos|vehiculos) tienen(?: disponibles)?(?: en stock)?(?: actualmente)?|que (?:autos|vehiculos) hay(?: disponibles| en stock)?|quiero ver (?:el stock|los autos disponibles))$/;
const generalQuestions = (Object.keys(generalChatQuestions) as (keyof typeof generalChatQuestions)[])
  .map(key => [key, normalizeOpening(generalChatQuestions[key])] as const);
const vehicleQuestions = (Object.keys(vehicleChatQuestionPrefixes) as VehicleChatQuestion[])
  .map(key => [key, `${normalizeOpening(vehicleChatQuestionPrefixes[key])} `] as const);

export function matchPresetQuestion(opening: string, hasCurrentCar: boolean) {
  const general = generalQuestions.find(([, question]) => opening === question)?.[0];
  if (general || stockQuestions.test(opening)) return { scope: 'general', key: general ?? 'stock' } as const;
  const vehicle = hasCurrentCar ? vehicleQuestions.find(([, prefix]) => opening.startsWith(prefix))?.[0] : undefined;
  return vehicle ? { scope: 'vehicle', key: vehicle } as const : null;
}

export function buildVehiclePresetReply(key: VehicleChatQuestion, opening: string, car: AgentPromptVehicle | undefined, replies: ChatPresetReplies) {
  if (!car) return replies.vehicleUnavailable;
  const question = vehicleChatQuestion(key, `${car.marca} ${car.modelo}`);
  if (opening !== normalizeOpening(question)) return null;
  if (key !== 'vehiclePrice') return replies[key];

  const prices = formatChatPrices(car);
  const price = prices ? `Precio publicado: ${prices}.` : replies.vehiclePriceUnavailable;
  const financing = sanitizePromptText(car.financiacion_detalle).trim();
  return financing
    ? `${price}\n\nFinanciación publicada:\n${financing}\n\n${replies.vehicleFinancingPublished}`
    : `${price}\n\n${replies.vehicleFinancing}`;
}
