import { AVAILABLE_STOCK_QUESTION } from './chatLimits.ts';

export const generalChatQuestions = {
  stock: AVAILABLE_STOCK_QUESTION,
  financing: '¿Cómo funciona la financiación y qué anticipo se necesita?',
  warranty: '¿Qué garantía mecánica tienen los autos usados?',
  tradeIn: '¿Aceptan permutas o autos usados como parte de pago?',
};

export const vehicleChatQuestionPrefixes = {
  vehiclePrice: '¿Cuánto vale y qué financiación tiene este',
  vehicleTradeIn: '¿Aceptan permutas o autos usados como parte de pago por este',
  vehicleVisit: '¿Puedo coordinar una visita para ir a ver este',
  vehicleWarranty: '¿Qué garantía mecánica y papeles tiene este',
};

export type VehicleChatQuestion = keyof typeof vehicleChatQuestionPrefixes;

export function vehicleChatQuestion(question: VehicleChatQuestion, title: string) {
  return `${vehicleChatQuestionPrefixes[question]} ${title}?`;
}
