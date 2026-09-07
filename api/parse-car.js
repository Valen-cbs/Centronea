import { z } from 'zod';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { generateObject } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';

const parseRequestSchema = z.object({
  text: z.string().min(1, 'El texto es obligatorio'),
  currentState: z.record(z.any()).optional().default({}),
});

const carExtractionSchema = z.object({
  marca: z.string().describe('Marca del vehículo, ej. Toyota, Ford. Vacío si no se menciona.'),
  modelo: z.string().describe('Modelo y versión del vehículo. Vacío si no se menciona.'),
  anio: z.number().int().nullable().describe('Año de fabricación. Null si no se menciona.'),
  kilometros: z.number().int().nullable().describe('Kilometraje del vehículo. 0 si es 0km. Null si no se menciona.'),
  precio: z.number().nullable().describe('Precio en dólares (USD). Null si no se menciona.'),
  precio_ars: z.number().nullable().describe('Precio en pesos argentinos (ARS). Null si no se menciona.'),
  estado: z.enum(['Nuevo', 'Usado']).describe('Estado del vehículo. Asumir Usado a menos que diga 0km o Nuevo.'),
  descripcion: z.string().describe('Una descripción profesional, atractiva y orientada a la venta, redactada en base a los detalles mencionados. Usa emojis discretos y viñetas si hay muchas características.'),
  respuestaAsistente: z.string().describe('Un mensaje amigable y corto (max 2 oraciones) del asistente dirigido a Miguel (el administrador), comentando sobre lo que se actualizó, detectó o si falta algún dato clave (ej. "¡Listo Miguel! Anoté el Corolla, pero me falta el año. ¿Te acordás cuál es?").'),
});

export const config = {
  maxDuration: 60,
};

export default createRouter({
  POST: apiHandler({ body: parseRequestSchema, auth: true }, async (req, res) => {
    const { text, currentState } = req.body;
    
    const googleApiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
    if (!googleApiKey) {
      return res.status(503).json({ error: 'Servicio de IA no configurado.' });
    }

    const google = createGoogleGenerativeAI({ apiKey: googleApiKey });
    const model = google('gemini-3.5-flash');

    const systemPrompt = `
Sos el Asistente de Inteligencia Artificial de la concesionaria Centronea.
Tu tarea es ayudar a Miguel (el administrador) a cargar o actualizar la ficha de un vehículo en base a sus instrucciones de voz o texto.

Estado actual de la ficha del vehículo (antes de esta instrucción):
${JSON.stringify(currentState, null, 2)}

Instrucción de Miguel:
"${text}"

Actualizá los campos de la ficha aplicando la instrucción de Miguel sobre el estado actual. 
Si Miguel da datos nuevos, agregalos o sobreescribí los viejos.
Si Miguel pide corregir algo, cambialo.
Generá una descripción de venta profesional basada en todo lo que sabemos.
Y finalmente, dejá un mensaje de respuesta corto y conversacional (respuestaAsistente) confirmándole lo que hiciste o preguntándole si falta algo clave.
`;

    try {
      const result = await generateObject({
        model,
        schema: carExtractionSchema,
        prompt: systemPrompt,
      });

      return res.json({ result: result.object });
    } catch (err) {
      console.error('[Parse Car API] Error:', err);
      return res.status(500).json({ error: 'No se pudo procesar la instrucción.' });
    }
  }),
});
