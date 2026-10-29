import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { claimFlyerJobs, completeFlyerAnalysis, failFlyerJob, recordNonFinancingPhoto } from '../_repositories/flyerAnalysisRepository.js';
import { invalidateData } from '../_lib/dataCache.js';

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

/**
 * Obtiene los modelos candidatos de Google Gemini para visión y análisis OCR.
 */
export function getVisionCandidateModels() {
  const models = [
    process.env.GEMINI_VISION_MODEL,
    process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite',
    'gemini-flash-lite-latest',
  ].filter(Boolean);

  return [...new Set(models)];
}

/**
 * Analiza un buffer de imagen para detectar si es un flyer de financiación.
 *
 * @param {Buffer} buffer - Buffer binario de la imagen
 * @param {string} mimeType - Tipo MIME (image/jpeg, image/png, image/webp)
 * @returns {Promise<{ isFlyer: boolean, summary?: string, raw?: any, error?: string }>}
 */
export async function analyzeImageForFlyer(buffer, mimeType = 'image/jpeg', { signal = undefined } = {}) {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('[FlyerAnalysis] Falta GOOGLE_GENERATIVE_AI_API_KEY para visión.');
    return { isFlyer: false, error: 'API key no configurada' };
  }

  const google = createGoogleGenerativeAI({ apiKey });
  const candidates = getVisionCandidateModels();
  let lastError = null;

  for (const modelName of candidates) {
    signal?.throwIfAborted();
    try {
      const response = await generateText({
        model: google(modelName),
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
        abortSignal: signal ? AbortSignal.any([signal, AbortSignal.timeout(45000)]) : AbortSignal.timeout(45000),
      });

      if (response.finishReason === 'length') throw new Error('Respuesta de análisis truncada.');
      const text = response.text || '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('El análisis no devolvió un JSON válido.');
      }

      let parsed;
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

      if (parsed?.es_flyer === true && typeof parsed.resumen_markdown === 'string' && parsed.resumen_markdown.trim()) {
        return {
          isFlyer: true,
          summary: parsed.resumen_markdown.trim(),
          raw: parsed,
        };
      }

      if (parsed?.es_flyer === false) return { isFlyer: false };
      throw new Error('El análisis devolvió un resultado incompleto.');
    } catch (err) {
      signal?.throwIfAborted();
      lastError = err;
      console.warn(`[FlyerAnalysis] Modelo ${modelName} falló: ${err?.message}, probando siguiente...`);
    }
  }

  console.error('[FlyerAnalysis] No se pudo analizar la imagen con los modelos disponibles:', lastError?.message);
  return { isFlyer: false, error: lastError?.message || 'No se pudo analizar la imagen.' };
}

/**
 * Descarga una imagen desde una URL pública con timeout y control de errores.
 */
async function fetchImageBuffer(url, signal) {
  const timeout = AbortSignal.timeout(10000);
  const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al descargar imagen: ${url}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const mimeType = response.headers.get('content-type') || 'image/jpeg';
  return { buffer, mimeType };
}

/** Recorre las candidatas desde el final y reutiliza negativas ya comprobadas. */
async function analyzeCarPhotos(fotos, job, signal, progress) {
  const checked = new Set(job.checked_urls || []);
  const candidates = new Set(job.candidate_urls || fotos);
  for (const photoUrl of [...new Set(fotos)].reverse()) {
    if (!photoUrl || !candidates.has(photoUrl) || checked.has(photoUrl)) continue;
    signal.throwIfAborted();
    const { buffer, mimeType } = await fetchImageBuffer(photoUrl, signal);
    const analysis = await analyzeImageForFlyer(buffer, mimeType, { signal });
    if (analysis.error) throw new Error(analysis.error);
    if (analysis.isFlyer && analysis.summary) {
      return { summary: analysis.summary, photoUrl };
    }
    // Una respuesta negativa válida se reutiliza también tras un timeout.
    if (await recordNonFinancingPhoto(job, photoUrl) === false) {
      throw new Error('El análisis fue reemplazado por otra edición.');
    }
    checked.add(photoUrl);
    progress.checked++;
  }
  const sourceKept = job.financiacion_detalle && job.financiacion_foto_url && fotos.includes(job.financiacion_foto_url);
  return sourceKept
    ? { summary: job.financiacion_detalle, photoUrl: job.financiacion_foto_url }
    : { summary: null, photoUrl: null };
}

export async function scanCarForFinancing(autoId, fotos = [], claimedJob = null, { signal = AbortSignal.timeout(FLYER_SCAN_BUDGET_MS) } = {}) {
  if (!autoId || !Array.isArray(fotos)) return null;
  let job = claimedJob;
  const progress = { checked: 0 };
  try {
    // Una señal vencida no debe reservar trabajo nuevo. Si ya se reservó,
    // también este control queda dentro de la finalización del intento.
    signal.throwIfAborted();
    job ||= (await claimFlyerJobs(1, { autoId, fotos }))[0];
    if (!job) return null;
    signal.throwIfAborted();
    const photos = job.fotos || fotos;
    const { summary, photoUrl } = await analyzeCarPhotos(photos, job, signal, progress);
    signal.throwIfAborted();
    const applied = await completeFlyerAnalysis(autoId, photos, summary, job, photoUrl);
    if (applied && (summary !== (job.financiacion_detalle ?? null) || photoUrl !== (job.financiacion_foto_url ?? null))) {
      invalidateData('vehicles');
    }
    return applied ? summary : null;
  } catch (error) {
    if (job) {
      try {
        // Continuar un barrido largo con progreso no consume los intentos de
        // errores del proveedor ni vuelve a analizar las mismas imágenes.
        await failFlyerJob(job, error.message, { continueScan: signal.aborted && progress.checked > 0 });
      } catch (queueError) {
        console.error('[FlyerJobs] No se pudo registrar el reintento:', queueError.message);
      }
    }
    throw error;
  }
}

/** Procesa la outbox con un presupuesto total y recuperación durable. */
export async function processPendingFlyerJobs(limit = 10, { budgetMs = FLYER_SCAN_BUDGET_MS, signal = AbortSignal.timeout(budgetMs) } = {}) {
  let processed = 0;
  let completed = 0;
  const deadline = Date.now() + budgetMs;
  for (let index = 0; index < limit; index++) {
    if (signal.aborted || Date.now() >= deadline) break;
    const [job] = await claimFlyerJobs(1);
    if (!job) break;
    processed++;
    try {
      await scanCarForFinancing(job.auto_id, job.fotos || [], job, { signal });
      completed++;
    } catch (err) {
      console.error(`[FlyerJobs] Error procesando job ${job.id}:`, err?.message);
    }
  }
  return { processed, completed };
}
