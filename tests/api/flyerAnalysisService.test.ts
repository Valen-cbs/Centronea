import { assert, describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Estas pruebas aíslan la orquestación. SSRF, límites y streams reales del
// descargador se verifican por separado en flyerImage.test.js.
vi.mock('../../api/_lib/flyerImage.js', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../api/_lib/flyerImage.js')>(),
  fetchImageBuffer: async (url: string, signal?: AbortSignal) => {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('Download failed');
    return { buffer: Buffer.from(await response.arrayBuffer()), mimeType: response.headers.get('content-type') };
  },
}));

const deps = vi.hoisted(() => ({
  invalidateByTag: vi.fn(),
  generateText: vi.fn(),
  complete: vi.fn(),
  claim: vi.fn(),
  fail: vi.fn(),
  record: vi.fn(),
}));

vi.mock('@vercel/functions', () => ({ invalidateByTag: deps.invalidateByTag }));

vi.mock('ai', () => ({
  generateText: deps.generateText,
}));

vi.mock('../../api/_repositories/flyerAnalysisRepository.js', () => ({
  completeFlyerAnalysis: deps.complete,
  claimFlyerJobs: deps.claim,
  failFlyerJob: deps.fail,
  recordNonFinancingPhoto: deps.record,
}));

import {
  analyzeImageForFlyer,
  scanCarForFinancing,
  processPendingFlyerJobs,
  FLYER_SYSTEM_PROMPT,
} from '../../api/_services/flyerAnalysisService.js';

describe('flyerAnalysisService - Analizador de Flyers de Financiación con Gemini', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    deps.generateText.mockReset();
    deps.complete.mockReset().mockResolvedValue(true);
    deps.claim.mockReset().mockResolvedValue([{ id: 1, attempts: 1 }]);
    deps.fail.mockReset().mockResolvedValue(undefined);
    deps.record.mockReset().mockResolvedValue(undefined);
    process.env = { ...originalEnv, GOOGLE_GENERATIVE_AI_API_KEY: 'test-google-key' };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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

    assert.isTrue(result.isFlyer);
    expect(result.summary).toContain('Entrega mínima: $ 25.680.000');
    expect(result.raw).toMatchObject({ vehiculo: 'Koleos 2.5 4x4 2024' });
  });

  it('analyzeImageForFlyer retorna isFlyer: false si la imagen es una foto común sin cuotas', async () => {
    deps.generateText.mockResolvedValueOnce({
      text: JSON.stringify({ es_flyer: false }),
    });

    const buffer = Buffer.from('fake-car-photo');
    const result = await analyzeImageForFlyer(buffer, 'image/jpeg');

    expect(result).toMatchObject({ isFlyer: false });
    expect(result).not.toHaveProperty('summary');
  });

  it('analyzeImageForFlyer es resiliente si falta la API key', async () => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    const buffer = Buffer.from('fake-data');
    const result = await analyzeImageForFlyer(buffer);

    assert.isFalse(result.isFlyer);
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

    process.env.VERCEL = '1';
    const summary = await scanCarForFinancing(autoId, fotos);
    expect(deps.invalidateByTag).toHaveBeenCalledExactlyOnceWith(['public-auto-' + autoId]);

    expect(summary).toBe('• Entrega mínima: $ 25.680.000');
    // Se analiza la última foto y se permite una sola descarga anticipada.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(deps.generateText).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://r2.centronea.com/autos/flyer_final.jpg',
      expect.anything(),
    );
    // Verificamos que guardó en la base de datos
    expect(deps.complete).toHaveBeenCalledWith(
      autoId,
      fotos,
      '• Entrega mínima: $ 25.680.000',
      { id: 1, attempts: 1 },
      fotos.at(-1),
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
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(deps.generateText).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(1, 'https://r2.centronea.com/autos/baul_sin_texto.jpg', expect.anything());
    expect(fetchMock).toHaveBeenNthCalledWith(2, 'https://r2.centronea.com/autos/flyer_penultimo.jpg', expect.anything());
    expect(deps.complete).toHaveBeenCalledWith(autoId, fotos, '• 24 cuotas fijas', { id: 1, attempts: 1 }, fotos[1]);
  });

  it('scanCarForFinancing guarda null si el auto no tiene fotos', async () => {
    const autoId = 'auto-sin-fotos';
    const summary = await scanCarForFinancing(autoId, []);

    expect(summary).toBeNull();
    expect(deps.complete).toHaveBeenCalledWith(autoId, [], null, { id: 1, attempts: 1 }, null);
  });

  it('no analiza ni escribe sin una reserva disponible', async () => {
    deps.claim.mockResolvedValue([]);
    await expect(scanCarForFinancing('one', ['photo'])).resolves.toBeNull();
    expect(deps.generateText).not.toHaveBeenCalled();
    expect(deps.complete).not.toHaveBeenCalled();
  });

  it('no reserva trabajos cuando el presupuesto del lote ya se agotó', async () => {
    await expect(processPendingFlyerJobs(10, { budgetMs: 0 })).resolves.toEqual({ processed: 0, completed: 0 });
    expect(deps.claim).not.toHaveBeenCalled();
  });

  it('propaga la cancelación al modelo y no inicia otros trabajos ni modelos', async () => {
    const controller = new AbortController();
    const job = { id: 3, auto_id: 'one', attempts: 1, fotos: ['photo'] };
    deps.claim.mockResolvedValue([job]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new ArrayBuffer(3) }));
    deps.generateText.mockImplementation(async ({ abortSignal }) => {
      controller.abort(new Error('Presupuesto agotado'));
      expect(abortSignal.aborted).toBe(true);
      throw abortSignal.reason;
    });
    await expect(processPendingFlyerJobs(10, { signal: controller.signal })).resolves.toEqual({ processed: 1, completed: 0 });
    expect(deps.generateText).toHaveBeenCalledTimes(1);
    expect(deps.claim).toHaveBeenCalledTimes(1);
    expect(deps.complete).not.toHaveBeenCalled();
    expect(deps.fail).toHaveBeenCalledWith(job, 'Presupuesto agotado', { continueScan: false });
  });

  it.each(['{}', '{"es_flyer":"false"}', '{"es_flyer":true,"resumen_markdown":" "}', 'sin JSON'])('reports invalid model output as an error: %s', async text => {
    deps.generateText.mockResolvedValue({ text });
    const result = await analyzeImageForFlyer(Buffer.from('photo'));
    assert.isFalse(result.isFlyer);
    expect(result.error).toBeTruthy();
  });

  it.each(['provider', 'download', 'credentials', 'truncated'])('preserves financing and does not complete jobs on %s failure', async failure => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new ArrayBuffer(3) }));
    deps.generateText.mockResolvedValue({ text: '{"es_flyer":false}' });
    if (failure === 'provider') deps.generateText.mockRejectedValue(new Error('Provider unavailable'));
    if (failure === 'download') vi.mocked(globalThis.fetch).mockRejectedValue(new Error('Download failed'));
    if (failure === 'credentials') { delete process.env.GOOGLE_GENERATIVE_AI_API_KEY; delete process.env.GEMINI_API_KEY; }
    if (failure === 'truncated') deps.generateText.mockResolvedValue({ text: '{"es_flyer":false}', finishReason: 'length' });
    await expect(scanCarForFinancing('one', ['https://photos.example/a.jpg'])).rejects.toThrow();
    expect(deps.complete).not.toHaveBeenCalled();
  });

  it('does not infer absence when one download fails and another photo is a valid negative', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('Download failed')).mockResolvedValue({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new ArrayBuffer(3) }));
    deps.generateText.mockResolvedValue({ text: '{"es_flyer":false}' });
    await expect(scanCarForFinancing('one', ['https://photos.example/a.jpg','https://photos.example/b.jpg'])).rejects.toThrow('Download failed');
    expect(deps.complete).not.toHaveBeenCalled();
  });

  it('keeps the existing negative-result behavior after successful analysis', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new ArrayBuffer(3) }));
    deps.generateText.mockResolvedValue({ text: '{"es_flyer":false}' });
    await expect(scanCarForFinancing('one', ['https://photos.example/a.jpg'])).resolves.toBeNull();
    expect(deps.complete).toHaveBeenCalledWith('one', ['https://photos.example/a.jpg'], null, { id: 1, attempts: 1 }, null);
  });

  it('records an analysis failure instead of completing the maintenance job', async () => {
    const job = { id: 7, auto_id: 'one', attempts: 1, fotos: ['https://photos.example/a.jpg'] };
    deps.claim.mockResolvedValueOnce([job]);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Download failed')));
    await processPendingFlyerJobs(1);
    expect(deps.fail).toHaveBeenCalledWith(job, 'Download failed', { continueScan: false });
    expect(deps.complete).not.toHaveBeenCalled();
  });

  it('does not acknowledge a job when persisting a negative result fails', async () => {
    const job = { id: 8, auto_id: 'one', attempts: 2, fotos: [] };
    deps.complete.mockRejectedValueOnce(new Error('SQL unavailable'));
    await expect(scanCarForFinancing('one', [], job)).rejects.toThrow('SQL unavailable');
    expect(deps.fail).toHaveBeenCalledWith(job, 'SQL unavailable', { continueScan: false });
  });

  it('discards an old analysis after photos were replaced and only completes its own job', async () => {
    const oldPhotos = ['https://photos.example/old.jpg'];
    const newPhotos = ['https://photos.example/new.jpg'];
    const oldJob = { id: 9, attempts: 1, auto_id: 'one' };
    const newJob = { id: 10, attempts: 1, auto_id: 'one' };
    const { promise, resolve: finishOld } = Promise.withResolvers<{ text: string }>();
    deps.generateText.mockImplementationOnce(() => promise)
      .mockResolvedValueOnce({ text: '{"es_flyer":true,"resumen_markdown":"Condiciones nuevas"}' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new ArrayBuffer(3) }));
    let persisted = '';
    deps.complete.mockImplementation(async (_autoId, fotos, summary) => {
      if (fotos[0] !== newPhotos[0]) return false;
      persisted = summary;
      return true;
    });
    const oldScan = scanCarForFinancing('one', oldPhotos, oldJob);
    await vi.waitFor(() => expect(deps.generateText).toHaveBeenCalledOnce());
    await expect(scanCarForFinancing('one', newPhotos, newJob)).resolves.toBe('Condiciones nuevas');
    finishOld({ text: '{"es_flyer":true,"resumen_markdown":"Condiciones viejas"}' });
    await expect(oldScan).resolves.toBeNull();
    expect(persisted).toBe('Condiciones nuevas');
    expect(deps.complete).toHaveBeenCalledWith('one', oldPhotos, 'Condiciones viejas', oldJob, oldPhotos[0]);
    expect(deps.complete).toHaveBeenCalledWith('one', newPhotos, 'Condiciones nuevas', newJob, newPhotos[0]);
  });
});


describe('barrido completo y recuperación de fotos de financiación', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    deps.generateText.mockReset();
    deps.complete.mockReset().mockResolvedValue(true);
    deps.claim.mockReset().mockResolvedValue([{ id: 1, attempts: 1 }]);
    deps.fail.mockReset().mockResolvedValue(undefined);
    deps.record.mockReset().mockResolvedValue(undefined);
    vi.stubEnv('GOOGLE_GENERATIVE_AI_API_KEY', 'test-google-key');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  function mockImages() {
    vi.stubGlobal('fetch', vi.fn(async url => ({ ok: true, headers: { get: () => 'image/webp' }, arrayBuffer: async () => new TextEncoder().encode(url).buffer })));
    deps.generateText.mockImplementation(async ({ messages }) => ({ text: JSON.stringify(
      messages[0].content[1].data.toString().includes('plate')
        ? { es_flyer: true, resumen_markdown: 'Condiciones de la placa' } : { es_flyer: false }
    ) }));
  }

  it('recorre todas las fotos desde la última y encuentra una placa en la primera posición', async () => {
    mockImages();
    const photos = ['plate', 'front', 'side', 'interior'];
    await expect(scanCarForFinancing('car', photos)).resolves.toBe('Condiciones de la placa');
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([...photos].reverse());
    expect(deps.complete).toHaveBeenCalledWith('car', photos, 'Condiciones de la placa', expect.anything(), 'plate');
  });

  it('analiza sólo candidatas nuevas y conserva la placa identificada si son fotos normales', async () => {
    mockImages();
    const job = { id: 4, attempts: 1, auto_id: 'car', fotos: ['plate', 'new-normal', 'old-normal'], candidate_urls: ['new-normal'], financiacion_detalle: 'Condiciones vigentes', financiacion_foto_url: 'plate' };
    await expect(scanCarForFinancing('car', job.fotos, job)).resolves.toBe('Condiciones vigentes');
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual(['new-normal']);
    expect(deps.complete).toHaveBeenCalledWith('car', job.fotos, 'Condiciones vigentes', job, 'plate');
  });

  it('reanuda sin repetir fotos descartadas y deja null si se retiró la placa y no hay otra', async () => {
    mockImages();
    const job = { id: 4, attempts: 1, auto_id: 'car', fotos: ['one', 'two'], candidate_urls: ['one', 'two'], checked_urls: ['two'] };
    await expect(scanCarForFinancing('car', job.fotos, job)).resolves.toBeNull();
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual(['one']);
    expect(deps.complete).toHaveBeenCalledWith('car', job.fotos, null, job, null);
  });

  it('registra el fallo si el plazo vence durante la reserva', async () => {
    const controller = new AbortController();
    const job = { id: 9, attempts: 1, auto_id: 'car', fotos: ['photo'] };
    deps.claim.mockImplementationOnce(async () => { controller.abort(new Error('Deadline during claim')); return [job]; });
    await expect(processPendingFlyerJobs(1, { signal: controller.signal })).resolves.toEqual({ processed: 1, completed: 0 });
    expect(deps.fail).toHaveBeenCalledWith(job, 'Deadline during claim', { continueScan: false });
  });

  it('conserva progreso y no consume intentos de errores cuando un barrido largo alcanza el límite', async () => {
    mockImages();
    const controller = new AbortController();
    const job = { id: 10, attempts: 1, auto_id: 'car', fotos: ['first', 'last'] };
    deps.record.mockImplementationOnce(async () => controller.abort(new Error('Budget')));
    await expect(scanCarForFinancing('car', job.fotos, job, { signal: controller.signal })).rejects.toThrow('Budget');
    expect(deps.record).toHaveBeenCalledWith(job, 'last');
    expect(deps.fail).toHaveBeenCalledWith(job, 'Budget', { continueScan: true });
    expect(deps.complete).not.toHaveBeenCalled();
  });
  it('detiene el barrido si otra edición reemplazó el trabajo, sin consumir IA para las fotos restantes', async () => {
    mockImages();
    deps.record.mockResolvedValueOnce(false);
    await expect(scanCarForFinancing('car', ['one', 'two', 'three'])).rejects.toThrow('reemplazado');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(deps.generateText).toHaveBeenCalledTimes(1);
    expect(deps.complete).not.toHaveBeenCalled();
  });

});
