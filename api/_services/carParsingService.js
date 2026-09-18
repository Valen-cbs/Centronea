import { generateText } from 'ai';
import { getCandidateModels } from './aiModelRegistry.js';
import { parsedCarSchema } from '../_schemas/carParsingSchemas.js';
import { HttpError } from '../_lib/httpError.js';

export async function parseCarInstruction({ text, currentState }, signal = AbortSignal.timeout(25000)) {
  const candidates = getCandidateModels();
  if (candidates.length === 0) {
    throw new HttpError(503, 'Servicio de IA no configurado.');
  }

  const systemPrompt = `
Sos el Asistente de Inteligencia Artificial de la concesionaria Centronea.
Tu tarea es ayudar a Miguel (el dueño y administrador) a dar de alta o actualizar la ficha de un vehículo en base a sus instrucciones de voz o texto.

Estado actual de la ficha del vehículo (antes de esta instrucción):
${JSON.stringify(currentState, null, 2)}

Instrucción de Miguel:
"${text}"

Campos obligatorios y prioritarios de la ficha:
1. Marca (ej: Toyota, Ford, Chevrolet)
2. Modelo y versión (ej: Corolla XEI, Ranger XLT)
3. Año de fabricación (ej: 2022)
4. Estado ("Nuevo" para 0km / a estrenar, o "Usado")

Reglas para el campo "estado":
- Si Miguel menciona "0km", "cero km", "nuevo", "a estrenar" o "sin rodar": el estado DEBE ser "Nuevo". Si no especificó kilometraje, asigná kilometros: 0.
- Si Miguel menciona kilometraje mayor a 0, o palabras como "usado", "segunda mano": el estado DEBE ser "Usado".
- Si el estado no fue mencionado: si el kilometraje es mayor a 0 o el año es anterior al año corriente, asigná "Usado"; si currentState ya tenía un estado válido, conservalo.

Actualizá los campos de la ficha aplicando la instrucción de Miguel sobre el estado actual.
Si Miguel da datos nuevos, agregalos o sobreescribí los viejos.
Si Miguel pide corregir algo, cambialo.
Generá una descripción de venta profesional en texto plano (sin markdown, sin asteriscos, sin emojis). Si el vehículo tiene equipamiento relevante, listá cada característica en una línea separada, comenzando con un guion simple "-". Máximo 6 líneas. Ejemplo de formato correcto:
- Motor 2.0 turbo 170cv
- Caja automática CVT
- Techo panorámico
- 4 airbags
En "respuestaAsistente": redactá una respuesta amigable y corta (máximo 2 oraciones) confirmando lo que hiciste y, si falta alguno de los datos prioritarios obligatorios (marca, modelo, año, estado nuevo/usado, o precio), consultáselo amablemente a Miguel para completar la ficha.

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
    signal.throwIfAborted();
    try {
      const response = await generateText({
        model: candidate.model,
        prompt: systemPrompt,
        maxOutputTokens: 700,
        abortSignal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
        temperature: 0.2,
        maxRetries: 0,
      });

      const jsonMatch = response.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        extractedData = parsedCarSchema.parse(JSON.parse(jsonMatch[0]));
        break;
      }
    } catch (err) {
      lastError = err;
      console.warn(`[Parse Car Fallback] Modelo ${candidate.name} falló (${err?.message}), probando siguiente...`);
    }
  }

  if (!extractedData) {
    console.error('[Parse Car API] Fallaron todos los modelos:', lastError);
    throw new HttpError(503, 'No se pudo procesar la instrucción en este momento.');
  }

  return extractedData;
}
