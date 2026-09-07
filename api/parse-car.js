import { z } from 'zod';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { generateText } from 'ai';
import { getCandidateModels } from './_services/aiModelRegistry.js';

const parseRequestSchema = z.object({
  text: z.string().min(1, 'El texto es obligatorio'),
  currentState: z.record(z.any()).optional().default({}),
});

export const config = {
  maxDuration: 30,
};

export default createRouter({
  POST: apiHandler({ body: parseRequestSchema, auth: true }, async (req, res) => {
    const { text, currentState } = req.body;

    const candidates = getCandidateModels();
    if (candidates.length === 0) {
      return res.status(503).json({ error: 'Servicio de IA no configurado.' });
    }

    const systemPrompt = `
Sos el Asistente de Inteligencia Artificial de la concesionaria Centronea.
Tu tarea es ayudar a Miguel (el dueño y administrador) a dar de alta o actualizar la ficha de un vehículo en base a sus instrucciones de voz o texto.

Estado actual de la ficha del vehículo (antes de esta instrucción):
${JSON.stringify(currentState, null, 2)}

Instrucción de Miguel:
"${text}"

Actualizá los campos de la ficha aplicando la instrucción de Miguel sobre el estado actual.
Si Miguel da datos nuevos, agregalos o sobreescribí los viejos.
Si Miguel pide corregir algo, cambialo.
Generá una descripción de venta profesional con viñetas y emojis si hay equipamiento.
Y redactá una respuesta amigable, corta (máximo 2 oraciones) confirmando lo que hiciste o consultando si falta algún dato clave (ej. precio o año).

Responde ÚNICAMENTE con un JSON válido con esta estructura exacta (sin markdown extra fuera del JSON):
{
  "marca": "string o vacío",
  "modelo": "string o vacío",
  "anio": number_o_null,
  "kilometros": number_o_null,
  "precio": number_o_null,
  "precio_ars": number_o_null,
  "estado": "Nuevo" o "Usado",
  "descripcion": "string con la descripción comercial",
  "respuestaAsistente": "string con tu mensaje a Miguel"
}
`;

    let extractedData = null;
    let lastError = null;

    for (const candidate of candidates) {
      try {
        const response = await generateText({
          model: candidate.model,
          prompt: systemPrompt,
          maxTokens: 700,
          temperature: 0.2,
          maxRetries: 0,
        });

        const jsonMatch = response.text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          extractedData = JSON.parse(jsonMatch[0]);
          break;
        }
      } catch (err) {
        lastError = err;
        console.warn(`[Parse Car Fallback] Modelo ${candidate.name} falló (${err?.message}), probando siguiente...`);
      }
    }

    if (!extractedData) {
      console.error('[Parse Car API] Fallaron todos los modelos:', lastError);
      return res.status(500).json({ error: 'No se pudo procesar la instrucción en este momento.' });
    }

    return res.json({ result: extractedData });
  }),
});
