import { describe, it, expect } from 'vitest';
import { cleanChatMarkdown } from '../../src/lib/chatMarkdownCleaner.js';

describe('chatMarkdownCleaner Unit Tests', () => {
  it('returns empty string if content is empty or null', () => {
    expect(cleanChatMarkdown('')).toBe('');
    expect(cleanChatMarkdown(null)).toBe('');
    expect(cleanChatMarkdown(undefined)).toBe('');
  });

  it('leaves standard text and links intact', () => {
    const text = 'Hola! Mirá este auto [Toyota Corolla](/auto/123). Está impecable.';
    expect(cleanChatMarkdown(text)).toBe(text);
  });

  it('converts markdown table with header and separator to clean bullet points', () => {
    const raw = [
      'Te paso los datos del vehículo:',
      '| Característica | Detalle |',
      '| --- | --- |',
      '| Motor | 1.8 Nafta 140 CV |',
      '| Transmisión | Automática CVT |',
      '| Kilometraje | 35.000 km |',
      'Cualquier duda consultame.',
    ].join('\n');

    const cleaned = cleanChatMarkdown(raw);
    expect(cleaned).toContain('Te paso los datos del vehículo:');
    expect(cleaned).not.toContain('| --- | --- |');
    expect(cleaned).not.toContain('| Motor |');
    expect(cleaned).toContain('• **Motor**: 1.8 Nafta 140 CV');
    expect(cleaned).toContain('• **Transmisión**: Automática CVT');
    expect(cleaned).toContain('• **Kilometraje**: 35.000 km');
    expect(cleaned).toContain('Cualquier duda consultame.');
  });

  it('converts multi-column comparison table without pipes', () => {
    const raw = [
      '| Modelo | Hilux | Ranger |',
      '| :--- | :--- | :--- |',
      '| Año | 2021 | 2022 |',
      '| Motor | 2.8 TDI | 3.2 TDCi |',
    ].join('\n');

    const cleaned = cleanChatMarkdown(raw);
    expect(cleaned).not.toContain('|');
    expect(cleaned).toContain('• **Año**: 2021 vs 2022');
    expect(cleaned).toContain('• **Motor**: 2.8 TDI vs 3.2 TDCi');
  });

  it('handles single-column tables or list with pipes gracefully', () => {
    const raw = [
      '| Revisión de 100 puntos aprobada |',
      '| Documentación al día |',
      '| Garantía de 3 meses |',
    ].join('\n');

    const cleaned = cleanChatMarkdown(raw);
    expect(cleaned).toContain('• Revisión de 100 puntos aprobada');
    expect(cleaned).toContain('• Documentación al día');
    expect(cleaned).toContain('• Garantía de 3 meses');
  });

  it('preserves code blocks containing pipes without transforming to bullets', () => {
    const raw = [
      'Ejemplo de código:',
      '```javascript',
      'const bitwise = a | b;',
      '```',
      'Fin del código.',
    ].join('\n');

    const cleaned = cleanChatMarkdown(raw);
    expect(cleaned).toContain('const bitwise = a | b;');
    expect(cleaned).not.toContain('•');
  });
});
