import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const deps = vi.hoisted(() => ({
  generateText: vi.fn(),
  updateFinanciacionDetalle: vi.fn().mockResolvedValue(true),
  getSql: vi.fn(),
}));

vi.mock('ai', () => ({
  generateText: deps.generateText,
}));

vi.mock('../../api/_repositories/autosRepository.js', () => ({
  updateFinanciacionDetalle: deps.updateFinanciacionDetalle,
}));

vi.mock('../../api/_lib/db.js', () => ({
  getSql: deps.getSql,
}));

import {
  analyzeImageForFlyer,
  scanCarForFinancing,
  FLYER_SYSTEM_PROMPT,
} from '../../api/_services/flyerAnalysisService.js';

describe('flyerAnalysisService - Analizador de Flyers de Financiación con Gemini', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv, GOOGLE_GENERATIVE_AI_API_KEY: 'test-google-key' };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it('FLYER_SYSTEM_PROMPT contiene directivas explícitas de detección y formato viñetas', () => {
    expect(FLYER_SYSTEM_PROMPT).toContain('CRITERIO DE DETECCIÓN');
    expect(FLYER_SYSTEM_PROMPT).toContain('es_flyer');
    expect(FLYER_SYSTEM_PROMPT).toContain('resumen_markdown');
  });

  it('analyzeImageForFlyer retorna isFlyer: true cuando la IA identifica una placa con cuotas', async () => {
    const mockFlyerJson = {
      es_flyer: true,
      vehiculo: 'Koleos 2.5 4x4 2024',
      entrega_minima: '$ 25.680.000',
      resumen_markdown: '• Entrega mínima: $ 25.680.000\n• 12 cuotas: $ 3.498.842',
    };

    deps.generateText.mockResolvedValueOnce({
      text: JSON.stringify(mockFlyerJson),
    });

    const buffer = Buffer.from('fake-image-data');
    const result = await analyzeImageForFlyer(buffer, 'image/jpeg');

    expect(result.isFlyer).toBe(true);
    expect(result.summary).toContain('Entrega mínima: $ 25.680.000');
    expect(result.raw.vehiculo).toBe('Koleos 2.5 4x4 2024');
  });

  it('analyzeImageForFlyer retorna isFlyer: false si la imagen es una foto común sin cuotas', async () => {
    deps.generateText.mockResolvedValueOnce({
      text: JSON.stringify({ es_flyer: false }),
    });

    const buffer = Buffer.from('fake-car-photo');
    const result = await analyzeImageForFlyer(buffer, 'image/jpeg');

    expect(result.isFlyer).toBe(false);
    expect(result.summary).toBeUndefined();
  });

  it('analyzeImageForFlyer es resiliente si falta la API key', async () => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    const buffer = Buffer.from('fake-data');
    const result = await analyzeImageForFlyer(buffer);

    expect(result.isFlyer).toBe(false);
    expect(result.error).toContain('API key');
  });

  it('scanCarForFinancing evalúa de atrás para adelante y se detiene en la primera coincidencia', async () => {
    const autoId = 'auto-uuid-123';
    const fotos = [
      'https://r2.centronea.com/autos/trompa.jpg',
      'https://r2.centronea.com/autos/lateral.jpg',
      'https://r2.centronea.com/autos/flyer_final.jpg',
    ];

    // Mock global fetch para descargar la foto
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'image/jpeg' },
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    });
    vi.stubGlobal('fetch', fetchMock);

    // Mock generateText para decir que la última foto SÍ es flyer
    deps.generateText.mockResolvedValueOnce({
      text: JSON.stringify({
        es_flyer: true,
        resumen_markdown: '• Entrega mínima: $ 25.680.000',
      }),
    });

    const summary = await scanCarForFinancing(autoId, fotos);

    expect(summary).toBe('• Entrega mínima: $ 25.680.000');
    // Verificamos que SOLO descargó la última foto (índice 2)
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://r2.centronea.com/autos/flyer_final.jpg',
      expect.anything(),
    );
    // Verificamos que guardó en la base de datos
    expect(deps.updateFinanciacionDetalle).toHaveBeenCalledWith(
      autoId,
      '• Entrega mínima: $ 25.680.000',
    );
  });

  it('scanCarForFinancing evalúa la penúltima si la última no es flyer, y limpia en null si ninguna coincide', async () => {
    const autoId = 'auto-uuid-456';
    const fotos = [
      'https://r2.centronea.com/autos/trompa.jpg',
      'https://r2.centronea.com/autos/flyer_penultimo.jpg',
      'https://r2.centronea.com/autos/baul_sin_texto.jpg',
    ];

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => 'image/jpeg' },
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    });
    vi.stubGlobal('fetch', fetchMock);

    // 1ra llamada (última foto): NO es flyer
    // 2da llamada (penúltima foto): SÍ es flyer
    deps.generateText
      .mockResolvedValueOnce({ text: JSON.stringify({ es_flyer: false }) })
      .mockResolvedValueOnce({
        text: JSON.stringify({
          es_flyer: true,
          resumen_markdown: '• 24 cuotas fijas',
        }),
      });

    const summary = await scanCarForFinancing(autoId, fotos);

    expect(summary).toBe('• 24 cuotas fijas');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(1, 'https://r2.centronea.com/autos/baul_sin_texto.jpg', expect.anything());
    expect(fetchMock).toHaveBeenNthCalledWith(2, 'https://r2.centronea.com/autos/flyer_penultimo.jpg', expect.anything());
    expect(deps.updateFinanciacionDetalle).toHaveBeenCalledWith(autoId, '• 24 cuotas fijas');
  });

  it('scanCarForFinancing guarda null si el auto no tiene fotos', async () => {
    const autoId = 'auto-sin-fotos';
    const summary = await scanCarForFinancing(autoId, []);

    expect(summary).toBeNull();
    expect(deps.updateFinanciacionDetalle).toHaveBeenCalledWith(autoId, null);
  });
});
