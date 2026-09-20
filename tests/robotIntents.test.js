import { describe, it, expect } from 'vitest';
import { getThinkingText } from '../src/lib/robotIntents.js';

describe('robotIntents - getThinkingText', () => {
  it('returns default fallback when query is empty or not a string', () => {
    expect(getThinkingText('')).toBe('Pensando respuesta...');
    expect(getThinkingText(null)).toBe('Pensando respuesta...');
    expect(getThinkingText(undefined)).toBe('Pensando respuesta...');
  });

  it('detects financing questions', () => {
    expect(getThinkingText('¿Cómo son las cuotas?')).toBe('Calculando financiación...');
    expect(getThinkingText('Quiero saber del crédito prendario')).toBe('Calculando financiación...');
    expect(getThinkingText('¿Cuál es la tasa de interés?')).toBe('Calculando financiación...');
  });

  it('detects trade-in / permuta questions', () => {
    expect(getThinkingText('¿Aceptan permuta de usados?')).toBe('Analizando permuta...');
    expect(getThinkingText('Toman mi auto como parte de pago?')).toBe('Analizando permuta...');
    expect(getThinkingText('Hacen llave contra llave?')).toBe('Analizando permuta...');
  });

  it('detects warranty and mechanical condition questions', () => {
    expect(getThinkingText('¿Tienen garantía los autos?')).toBe('Verificando garantía y estado...');
    expect(getThinkingText('¿En qué estado está el motor?')).toBe('Verificando garantía y estado...');
  });

  it('detects location and opening hours questions', () => {
    expect(getThinkingText('¿Dónde queda la agencia?')).toBe('Consultando horarios y visita...');
    expect(getThinkingText('¿A qué hora abren los sábados?')).toBe('Consultando horarios y visita...');
  });

  it('detects specific car models and capitalizes properly', () => {
    expect(getThinkingText('¿Tienen alguna Hilux disponible?')).toBe('Buscando datos de Hilux...');
    expect(getThinkingText('Precio del gol trend')).toBe('Buscando datos de GOL...');
    expect(getThinkingText('Me interesa el 208')).toBe('Buscando datos de 208...');
  });

  it('detects general catalog and stock queries', () => {
    expect(getThinkingText('¿Qué autos tienen en stock?')).toBe('Revisando stock disponible...');
    expect(getThinkingText('Quiero ver el catálogo')).toBe('Revisando stock disponible...');
  });
});
