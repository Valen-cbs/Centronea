import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { getSql } from '../_lib/db.js';
import { updateFinanciacionDetalle } from '../_repositories/autosRepository.js';
import { invalidateData } from '../_lib/dataCache.js';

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
export async function analyzeImageForFlyer(buffer, mimeType = 'image/jpeg') {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('[FlyerAnalysis] Falta GOOGLE_GENERATIVE_AI_API_KEY para visión.');
    return { isFlyer: false, error: 'API key no configurada' };
  }

  const google = createGoogleGenerativeAI({ apiKey });
  const candidates = getVisionCandidateModels();
  let lastError = null;

  for (const modelName of candidates) {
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
        abortSignal: AbortSignal.timeout(45000),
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
async function fetchImageBuffer(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al descargar imagen: ${url}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const mimeType = response.headers.get('content-type') || 'image/jpeg';
  return { buffer, mimeType };
}

/**
 * Escanea las fotos de un auto de atrás hacia adelante para detectar y guardar
 * la información de financiación en la columna `financiacion_detalle`.
 *
 * @param {string} autoId - UUID del vehículo
 * @param {string[]} fotos - Arreglo de URLs de fotos del auto
 * @returns {Promise<string|null>} El resumen de financiación guardado o null
 */
export async function scanCarForFinancing(autoId, fotos = []) {
  if (!autoId || !Array.isArray(fotos) || fotos.length === 0) {
    try {
      await updateFinanciacionDetalle(autoId, null);
      invalidateData('vehicles');
    } catch {}
    return null;
  }

  // Orden inverso: última foto primero, luego penúltima si existe (máximo 2 fotos para cuidar tokens)
  const candidateIndices = [fotos.length - 1];
  if (fotos.length > 1) {
    candidateIndices.push(fotos.length - 2);
  }

  let lastError = null;
  for (const index of candidateIndices) {
    const photoUrl = fotos[index];
    if (!photoUrl || typeof photoUrl !== 'string') continue;

    try {
      const { buffer, mimeType } = await fetchImageBuffer(photoUrl);
      const analysis = await analyzeImageForFlyer(buffer, mimeType);
      if (analysis.error) throw new Error(analysis.error);

      if (analysis.isFlyer && analysis.summary) {
        await updateFinanciacionDetalle(autoId, analysis.summary);
        invalidateData('vehicles');
        try {
          const sql = getSql();
          await sql`
            UPDATE flyer_analysis_jobs 
            SET status = 'completed', processed_at = NOW() 
            WHERE auto_id = ${autoId} AND status = 'pending'
          `;
        } catch (_) {}
        return analysis.summary;
      }
    } catch (err) {
      lastError = err;
      console.warn(`[FlyerAnalysis] Error al evaluar foto índice ${index} para auto ${autoId}:`, err?.message);
    }
  }

  // Un fallo no demuestra ausencia: conservar el resumen y no completar el trabajo.
  if (lastError) throw lastError;

  // Si ninguna de las fotos evaluadas fue un flyer, aseguramos que la columna quede en null
  try {
    await updateFinanciacionDetalle(autoId, null);
    invalidateData('vehicles');
    const sql = getSql();
    await sql`
      UPDATE flyer_analysis_jobs 
      SET status = 'completed', processed_at = NOW() 
      WHERE auto_id = ${autoId} AND status = 'pending'
    `;
  } catch (dbErr) {
    console.warn(`[FlyerAnalysis] Error al limpiar financiacion_detalle para auto ${autoId}:`, dbErr?.message);
  }

  return null;
}

/**
 * Procesa trabajos pendientes de la tabla outbox `flyer_analysis_jobs`.
 */
export async function processPendingFlyerJobs(limit = 10) {
  const sql = getSql();
  const jobs = await sql`
    SELECT j.id, j.auto_id, a.fotos
    FROM flyer_analysis_jobs j
    JOIN autos a ON a.id = j.auto_id
    WHERE j.status = 'pending' AND j.attempts < 3
    ORDER BY j.created_at ASC
    LIMIT ${limit}
  `;

  if (!jobs || jobs.length === 0) return { processed: 0 };

  let completed = 0;
  for (const job of jobs) {
    try {
      await sql`UPDATE flyer_analysis_jobs SET status = 'processing', attempts = attempts + 1 WHERE id = ${job.id}`;
      await scanCarForFinancing(job.auto_id, job.fotos || []);
      await sql`UPDATE flyer_analysis_jobs SET status = 'completed', processed_at = NOW() WHERE id = ${job.id}`;
      completed++;
    } catch (err) {
      console.error(`[FlyerJobs] Error procesando job ${job.id}:`, err?.message);
      await sql`UPDATE flyer_analysis_jobs SET status = 'failed', last_error = ${err?.message || 'Error desconocido'} WHERE id = ${job.id}`;
    }
  }

  return { processed: jobs.length, completed };
}
