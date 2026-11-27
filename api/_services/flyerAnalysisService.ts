import { publicCacheTags, revalidatePublicCache } from '../_lib/publicCache.ts';
import { generateText } from 'ai';
import { getCandidateModels } from './aiModelRegistry.ts';
import { beginAiAttempt } from './aiUsageService.ts';
import { claimFlyerJobs, completeFlyerAnalysis, failFlyerJob, recordNonFinancingPhoto } from '../_repositories/flyerAnalysisRepository.ts';
import type { FlyerAnalysis, FlyerProcessingDependencies, FlyerReservation } from './flyerAnalysisPorts.ts';
import { invalidateData } from '../_lib/dataCache.ts';
import { fetchImageBuffer, IneligibleFlyerImageError } from '../_lib/flyerImage.ts';

// Dejar margen de persistencia antes del límite de 300 s de las rutas de autos.
export const FLYER_SCAN_BUDGET_MS = 270_000;

export const FLYER_SYSTEM_PROMPT = `
Sos un analizador experto de placas publicitarias y flyers comerciales para concesionarias de autos (Centronea Automotores).
Tu tarea es analizar la imagen recibida para determinar si contiene condiciones comerciales oficiales de venta o financiación del vehículo.

CRITERIO DE DETECCIÓN:
1. Si la imagen es una foto normal del vehículo (chapa, pintura, trompa, llantas, interior, motor, baúl, paisaje) O NO contiene texto sobre financiación/cuotas/entrega mínima:
   Respondé ÚNICAMENTE este JSON:
   { "es_flyer": false }

2. Si la imagen SÍ es una placa publicitaria o flyer con información de financiación, entrega mínima, cuotas o transferencias (como la gráfica promocional de la agencia):
   Extraé los datos exactos y respondé con este JSON estructurado:
   {
     "es_flyer": true,
     "vehiculo": "Modelo si figura (ej. Koleos 2.5 4x4 Intens CVT 2024)",
     "entrega_minima": "Monto de anticipo o entrega mínima si figura",
     "precio": "Precio de lista si figura",
     "gastos_transferencia": "Gastos de transferencia si figuran (aclarando si están incluidos o no)",
     "cuotas": [
       { "cantidad": 12, "fijas": "monto fija", "variables": "monto variable" }
     ],
     "observaciones": "Cualquier otra condición o requisito relevante",
     "resumen_markdown": "Resumen conciso con viñetas limpias"
   }

FORMATO OBLIGATORIO DE resumen_markdown:
Generá un resumen claro y conciso con viñetas (sin tablas Markdown), por ejemplo:
• Entrega mínima para retirar: $ 25.680.000 (o vehículo usado en parte de pago)
• Financiación del saldo:
  - 12 cuotas: Fijas $ 3.498.842 | Variables $ 2.759.625
  - 18 cuotas: Fijas $ 2.677.859 | Variables $ 1.933.214
  - 24 cuotas: Fijas $ 2.316.712 | Variables $ 1.540.489
  - 36 cuotas: Fijas $ 1.995.164 | Variables $ 1.151.593
  - 48 cuotas: Fijas $ 1.868.177 | Variables $ 960.908
• Gastos de transferencia: $ 2.160.000 (no incluidos)
• Precio de lista: $ 54.000.000
`.trim();

/** Analiza una imagen para detectar una placa de financiación. */
export async function analyzeImageForFlyer(
  buffer: Buffer, mimeType = 'image/jpeg', { signal }: { signal?: AbortSignal } = {},
): Promise<FlyerAnalysis> {
  const candidates = await getCandidateModels({ purpose: 'vision' });
  if (!candidates.length) {
    console.warn('[FlyerAnalysis] Falta GOOGLE_GENERATIVE_AI_API_KEY para visión.');
    return { isFlyer: false, error: 'API key no configurada' };
  }

  let lastError = '';

  for (const [index, candidate] of candidates.entries()) {
    signal?.throwIfAborted();
    const attempt = beginAiAttempt('vision', candidate.name, index + 1);
    const deadline = signal ? AbortSignal.any([signal, AbortSignal.timeout(45000)]) : AbortSignal.timeout(45000);
    let answered = false;
    try {
      const response = await generateText({
        model: candidate.model,
        providerOptions: candidate.providerOptions,
        system: FLYER_SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: 'Analizá esta imagen y determiná si es una placa de financiación de Centronea.' },
              { type: 'file', data: buffer, mediaType: mimeType },
            ],
          },
        ],
        temperature: 0.1,
        maxOutputTokens: 850,
        maxRetries: 0,
        abortSignal: deadline,
      });
      answered = true;
      attempt.usage(response.usage);

      if (response.finishReason === 'length') throw new Error('Respuesta de análisis truncada.');
      const text = response.text || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('El análisis no devolvió un JSON válido.');
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(jsonMatch[0]);
      } catch {
        try {
          const cleaned = jsonMatch[0].replace(/,\s*([}\]])/g, '$1');
          parsed = JSON.parse(cleaned);
        } catch {
          throw new Error('El análisis devolvió un JSON inválido.');
        }
      }

      if (!parsed || typeof parsed !== 'object' || !('es_flyer' in parsed)) {
        throw new Error('El análisis devolvió un resultado incompleto.');
      }
      if (parsed.es_flyer === true && 'resumen_markdown' in parsed &&
          typeof parsed.resumen_markdown === 'string' && parsed.resumen_markdown.trim()) {
        attempt.finish('ok');
        return {
          isFlyer: true,
          summary: parsed.resumen_markdown.trim(),
          raw: parsed,
        };
      }

      if (parsed.es_flyer === false) { attempt.finish('ok'); return { isFlyer: false }; }
      throw new Error('El análisis devolvió un resultado incompleto.');
    } catch (err) {
      attempt.finish(signal?.aborted ? 'aborted' : deadline.aborted ? 'timeout' : answered ? 'invalid' : 'error', err);
      signal?.throwIfAborted();
      lastError = err instanceof Error ? err.message : String(err);
      console.warn(`[FlyerAnalysis] Modelo ${candidate.name} falló: ${lastError}, probando siguiente...`);
    }
  }

  console.error('[FlyerAnalysis] No se pudo analizar la imagen con los modelos disponibles:', lastError);
  return { isFlyer: false, error: lastError || 'No se pudo analizar la imagen.' };
}

/** Recorre las candidatas desde el final y reutiliza negativas ya comprobadas. */
async function analyzeCarPhotos(fotos: string[], job: FlyerReservation, signal: AbortSignal, progress: { checked: number },
  { readImage, analyze, recordNegative }: FlyerProcessingDependencies) {
  const checked = new Set(job.checked_urls || []);
  const candidates = new Set(job.candidate_urls || fotos);
  const remaining = [...new Set(fotos)].reverse().filter(url => url && candidates.has(url) && !checked.has(url));
  const downloads = new AbortController();
  const downloadSignal = AbortSignal.any([signal, downloads.signal]);
  const download = (url: string) => readImage(url, downloadSignal).then(
    image => ({ image, failed: false as const }),
    (error: unknown) => error instanceof IneligibleFlyerImageError
      ? { image: null, failed: false as const }
      : { error, failed: true as const },
  );
  let pending = remaining[0] ? download(remaining[0]) : undefined;
  try {
    for (const [index, photoUrl] of remaining.entries()) {
      signal.throwIfAborted();
      const result = await (pending ?? download(photoUrl));
      signal.throwIfAborted();
      if (result.failed) throw result.error;
      const image = result.image;
      const next = remaining[index + 1];
      pending = next ? download(next) : undefined;
      if (image) {
        const analysis = await analyze(image.buffer, image.mimeType, { signal });
        if (analysis.isFlyer) return { summary: analysis.summary, photoUrl };
        if (analysis.error) throw new Error(analysis.error);
      }
      // Los descartes y los resultados negativos se reutilizan tras un reintento.
      if (await recordNegative(job, photoUrl) === false) {
        throw new Error('El análisis fue reemplazado por otra edición.');
      }
      progress.checked++;
    }
  } finally {
    downloads.abort();
  }
  const { financiacion_detalle: summary, financiacion_foto_url: photoUrl } = job;
  return summary && photoUrl && fotos.includes(photoUrl)
    ? { summary, photoUrl }
    : { summary: null, photoUrl: null };
}

export function createFlyerProcessor(dependencies: FlyerProcessingDependencies) {
  async function scanCarForFinancing(
    autoId: string, fotos: string[] = [], claimedJob: FlyerReservation | null = null,
    { signal = AbortSignal.timeout(FLYER_SCAN_BUDGET_MS) }: { signal?: AbortSignal } = {},
  ) {
    if (!autoId || !Array.isArray(fotos)) return null;
    const started = performance.now();
    let job: FlyerReservation | null | undefined = claimedJob;
    const progress = { checked: 0 };
    try {
      // Una señal vencida no debe reservar trabajo nuevo. Si ya se reservó,
      // también este control queda dentro de la finalización del intento.
      signal.throwIfAborted();
      job ||= (await dependencies.claim(1, { autoId, fotos }))[0];
      if (!job) return null;
      signal.throwIfAborted();
      const photos = job.fotos || fotos;
      const { summary, photoUrl } = await analyzeCarPhotos(photos, job, signal, progress, dependencies);
      signal.throwIfAborted();
      const applied = await dependencies.finish(autoId, photos, summary, job, photoUrl);
      console.info('[CentroAI Vision Latency]', {
        totalMs: Math.round(performance.now() - started), rejectedPhotos: progress.checked, found: Boolean(photoUrl), applied,
      });
      if (applied && (summary !== (job.financiacion_detalle ?? null) || photoUrl !== (job.financiacion_foto_url ?? null))) {
        await dependencies.financingChanged(autoId);
      }
      return applied ? summary : null;
    } catch (error) {
      if (job) {
        try {
          // Continuar un barrido largo con progreso no consume los intentos de
          // errores del proveedor ni vuelve a analizar las mismas imágenes.
          const message = error instanceof Error ? error.message : String(error);
          await dependencies.fail(job, message, { continueScan: signal.aborted && progress.checked > 0 });
        } catch (queueError) {
          console.error('[FlyerJobs] No se pudo registrar el reintento:', queueError instanceof Error ? queueError.message : queueError);
        }
      }
      throw error;
    }
  }

  /** Procesa la outbox con un presupuesto total y recuperación durable. */
  async function processPendingFlyerJobs(limit = 10, { budgetMs = FLYER_SCAN_BUDGET_MS, signal = AbortSignal.timeout(budgetMs) } = {}) {
    let processed = 0;
    let completed = 0;
    const deadline = Date.now() + budgetMs;
    for (let index = 0; index < limit; index++) {
      if (signal.aborted || Date.now() >= deadline) break;
      const [job] = await dependencies.claim(1);
      if (!job) break;
      processed++;
      try {
        await scanCarForFinancing(job.auto_id, job.fotos || [], job, { signal });
        completed++;
      } catch (err) {
        console.error(`[FlyerJobs] Error procesando job ${job.id}:`, err instanceof Error ? err.message : err);
      }
    }
    return { processed, completed };
  }
  return { scanCarForFinancing, processPendingFlyerJobs };
}

export const { scanCarForFinancing, processPendingFlyerJobs } = createFlyerProcessor({
  claim: claimFlyerJobs,
  finish: completeFlyerAnalysis,
  fail: failFlyerJob,
  recordNegative: recordNonFinancingPhoto,
  readImage: fetchImageBuffer,
  analyze: analyzeImageForFlyer,
  financingChanged(autoId) {
    invalidateData('vehicles');
    invalidateData('config');
    return revalidatePublicCache(publicCacheTags.vehicle(autoId));
  },
});
