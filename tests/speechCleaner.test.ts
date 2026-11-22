import { describe, it, expect } from 'vitest';
import { cleanTextForSpeech, formatSpokenNumber } from '../shared/speechCleaner.js';

describe('speechCleaner - Normalizador Fonético y Filtro de Audio para Síntesis Neural', () => {
  describe('formatSpokenNumber', () => {
    it('formatea millones redondos', () => {
      expect(formatSpokenNumber('1000000')).toBe('1 millones');
      expect(formatSpokenNumber('25.000.000')).toBe('25 millones');
      expect(Reflect.apply(formatSpokenNumber, undefined, [30000000])).toBe('30 millones');
    });

    it('formatea millones con miles complementarios', () => {
      expect(formatSpokenNumber('25.500.000')).toBe('25 millones 500 mil');
      expect(formatSpokenNumber('12.350.000')).toBe('12 millones 350 mil');
    });

    it('formatea miles redondos y con resto', () => {
      expect(formatSpokenNumber('35.000')).toBe('35 mil');
      expect(formatSpokenNumber('15.000')).toBe('15 mil');
      expect(formatSpokenNumber('35.400')).toBe('35 mil 400');
      expect(formatSpokenNumber('1.250')).toBe('1 mil 250');
    });

    it('formatea centenas y números menores a mil directamente', () => {
      expect(formatSpokenNumber('500')).toBe('500');
      expect(formatSpokenNumber('45')).toBe('45');
      expect(formatSpokenNumber('0')).toBe('0');
    });

    it('retorna la entrada original si no es un número válido', () => {
      expect(formatSpokenNumber('invalido')).toBe('invalido');
    });
  });

  describe('cleanTextForSpeech', () => {
    it('retorna cadena vacía ante texto nulo, indefinido o vacío', () => {
      expect(cleanTextForSpeech('')).toBe('');
      expect(cleanTextForSpeech(null)).toBe('');
      expect(cleanTextForSpeech(undefined)).toBe('');
    });

    it('elimina enlaces que son botones o llamadas a la acción visuales', () => {
      const text = 'Tenemos unidades disponibles. [Ver auto](/auto/12) [Hablar con Miguel](whatsapp:miguel)';
      const cleaned = cleanTextForSpeech(text);
      expect(cleaned).not.toContain('Ver auto');
      expect(cleaned).not.toContain('Hablar con Miguel');
      expect(cleaned).not.toContain('/auto/12');
      expect(cleaned).toContain('Tenemos unidades disponibles.');
    });

    it('extrae el texto limpio de enlaces de vehículos informativos', () => {
      const text = 'Te sugiero ver el [Toyota Yaris XLS 2023](/auto/45) que está impecable.';
      const cleaned = cleanTextForSpeech(text);
      expect(cleaned).toContain('Toyota Yaris XLS 2023');
      expect(cleaned).not.toContain('/auto/45');
      expect(cleaned).not.toContain('[');
      expect(cleaned).not.toContain(']');
    });

    it('elimina frases residuales de botones de pantalla', () => {
      const text = 'Podés ver el auto y hacé clic acá para más detalles.';
      const cleaned = cleanTextForSpeech(text);
      expect(cleaned).not.toContain('ver el auto');
      expect(cleaned).not.toContain('hacé clic acá');
    });

    it('elimina etiquetas XML y URLs directas', () => {
      const text = 'Ingresá a https://centronea.com/catalogo o <button>click</button>';
      const cleaned = cleanTextForSpeech(text);
      expect(cleaned).not.toContain('https://');
      expect(cleaned).not.toContain('<button>');
    });

    it('elimina formato Markdown (negritas, cursivas, títulos, viñetas)', () => {
      const text = '### Vehículos Destacados\n- **Toyota Hilux**: _Excelente estado_\n* Garantía asegurada.';
      const cleaned = cleanTextForSpeech(text);
      expect(cleaned).not.toContain('###');
      expect(cleaned).not.toContain('**');
      expect(cleaned).not.toContain('_');
      expect(cleaned).not.toContain('- ');
      expect(cleaned).toContain('Toyota Hilux');
      expect(cleaned).toContain('Excelente estado');
    });

    it('elimina emojis para no confundir al sintetizador de voz', () => {
      const text = '¡Hola! 🚗✨ Unidad en perfecto estado 🛡️💎 listo para transferir 🔑';
      const cleaned = cleanTextForSpeech(text);
      expect(cleaned).not.toContain('🚗');
      expect(cleaned).not.toContain('✨');
      expect(cleaned).not.toContain('🛡️');
      expect(cleaned).not.toContain('💎');
      expect(cleaned).not.toContain('🔑');
      expect(cleaned).toContain('Unidad en perfecto estado');
    });

    it('normaliza precios en pesos argentinos a fonética oral rioplatense', () => {
      expect(cleanTextForSpeech('El precio es $25.000.000')).toContain('25 millones de pesos');
      expect(cleanTextForSpeech('Cuesta ARS $15.000.000')).toContain('15 millones de pesos');
      expect(cleanTextForSpeech('Valor $850.000')).toContain('850 mil pesos');
    });

    it('normaliza precios en dólares estadounidenses a fonética oral rioplatense', () => {
      expect(cleanTextForSpeech('El valor es USD 35.000')).toContain('35 mil dólares');
      expect(cleanTextForSpeech('Vale 24.000 USD')).toContain('24 mil dólares');
      expect(cleanTextForSpeech('Precio: U$D 18.000')).toContain('18 mil dólares');
    });

    it('reemplaza barras y separadores de tabla por conectores orales naturales', () => {
      const text = 'Transmisión Manual / Automática | Nafta';
      const cleaned = cleanTextForSpeech(text);
      expect(cleaned).toContain('Manual o Automática');
      expect(cleaned).toContain(', Nafta');
    });
  });
});



it('conserva los importes exactos de financiación sin redondear pesos', () => {
  expect(formatSpokenNumber('3.498.842')).toBe('3 millones 498 mil 842');
  expect(formatSpokenNumber('1.000.001')).toBe('1 millones 1');
  expect(cleanTextForSpeech('12 cuotas fijas de $ 3.498.842')).toBe('12 cuotas fijas de 3 millones 498 mil 842 pesos');
});

it('mantiene decimales del motor sin pausas internas y nombres de marcas completos', () => {
  expect(cleanTextForSpeech('Toyota Corolla con motor 1.8. Es automático.')).toBe('Toyota Corolla con motor 1.8. Es automático.');
  expect(cleanTextForSpeech('Motor 1,8, nafta.')).toBe('Motor 1,8, nafta.');
});
