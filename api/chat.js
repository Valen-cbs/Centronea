import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { chatRequestSchema } from './_schemas/chatSchemas.js';
import { getAllAvailableCarsForAgent } from './_repositories/autosRepository.js';
import { saveChatLog } from './_repositories/chatLogsRepository.js';
import { buildAgentSystemPrompt, auditResponseIntegrity } from './_lib/agentPrompt.js';
import { checkRateLimit } from './_lib/rateLimiter.js';
import { streamText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';

export const config = {
  maxDuration: 60,
};

// Obtiene la lista de candidatos de modelos gratuitos por orden de prioridad
function getCandidateModels() {
  const candidates = [];
  const googleApiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;

  if (googleApiKey) {
    const google = createGoogleGenerativeAI({ apiKey: googleApiKey });
    // 1. gemini-3.6-flash: Máxima calidad de respuesta, razonamiento comercial profundo y redacción superior
    candidates.push({ name: 'google:gemini-3.6-flash', model: google('gemini-3.6-flash') });
    // 2. gemini-flash-latest: Respaldo estándar de alta capacidad
    candidates.push({ name: 'google:gemini-flash-latest', model: google('gemini-flash-latest') });
    // 3. Modelos Lite como respaldo ante picos de saturación de Google
    candidates.push({ name: 'google:gemini-3.5-flash-lite', model: google('gemini-3.5-flash-lite') });
    candidates.push({ name: 'google:gemini-flash-lite-latest', model: google('gemini-flash-lite-latest') });
  }

  const groqApiKey = process.env.GROQ_API_KEY;
  if (groqApiKey) {
    const groq = createOpenAI({
      baseURL: 'https://api.groq.com/openai/v1',
      apiKey: groqApiKey,
    });
    candidates.push({ name: 'groq:llama-3.3-70b-versatile', model: groq('llama-3.3-70b-versatile') });
    candidates.push({ name: 'groq:llama-3.1-8b-instant', model: groq('llama-3.1-8b-instant') });
  }

  return candidates;
}

export default createRouter({
  POST: apiHandler({ body: chatRequestSchema }, async (req, res) => {
    // 1. Extracción de IP y validación de Rate Limit
    const forwardedFor = req.headers['x-forwarded-for'];
    const ip = (typeof forwardedFor === 'string' ? forwardedFor.split(',')[0] : req.socket?.remoteAddress || '127.0.0.1').trim();

    const rateLimitResult = await checkRateLimit(ip);
    if (!rateLimitResult.success) {
      return res.status(429).json({
        error: 'Estás enviando consultas muy rápido. Por favor aguardá unos instantes o consultanos directamente por WhatsApp.',
        fallbackToWhatsApp: true,
      });
    }

    const { messages, sessionId } = req.body;
    const lastUserMessage = messages.filter((m) => m.role === 'user').slice(-1)[0]?.content || '';

    // 2. Obtención de autos en tiempo real desde Neon DB
    let availableCars = [];
    try {
      availableCars = await getAllAvailableCarsForAgent();
    } catch (dbError) {
      console.error('[Chat API] Error al obtener catálogo de Neon DB:', dbError);
    }

    // 3. Generación del System Prompt Blindado con Guardrails
    const systemPrompt = await buildAgentSystemPrompt(availableCars);

    const conversationMessages = messages.slice(-15).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const candidates = getCandidateModels();

    if (candidates.length === 0) {
      return res.status(503).json({
        error: 'El asesor virtual no está disponible temporalmente (falta configurar GOOGLE_GENERATIVE_AI_API_KEY o GROQ_API_KEY). Podés escribirnos por WhatsApp.',
        fallbackToWhatsApp: true,
      });
    }

    // 4. Intentar con cada modelo candidato hasta que uno responda el primer chunk
    let successfulModelName = null;
    let iterator = null;
    let firstChunk = '';

    for (const candidate of candidates) {
      try {
        const streamResult = streamText({
          model: candidate.model,
          system: systemPrompt,
          messages: conversationMessages,
          temperature: 0.3,
          maxTokens: 800,
        });

        const iter = streamResult.textStream[Symbol.asyncIterator]();
        const first = await iter.next();

        firstChunk = first.done ? '' : first.value;
        iterator = iter;
        successfulModelName = candidate.name;
        break; // Éxito! Salimos del bucle de fallback
      } catch (candidateError) {
        console.warn(`[Chat Fallback] Modelo ${candidate.name} no disponible (${candidateError?.message || candidateError}), probando siguiente...`);
      }
    }

    // Si todos los proveedores fallaron
    if (!iterator || !successfulModelName) {
      return res.status(503).json({
        error: 'Nuestros servidores de atención automática están con alta demanda en este momento. Por favor contactanos por WhatsApp para recibir atención personalizada.',
        fallbackToWhatsApp: true,
      });
    }

    // 5. Configurar cabeceras para Streaming HTTP
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Transfer-Encoding', 'chunked');
    res.setHeader('X-Model-Used', successfulModelName);

    let fullResponseText = firstChunk;

    try {
      if (firstChunk) {
        res.write(firstChunk);
      }

      while (true) {
        const { value, done } = await iterator.next();
        if (done) break;
        fullResponseText += value;
        res.write(value);
      }
      
      // 6. Auditoría de Seguridad Post-Respuesta y Logging Asíncrono en Neon
      // Se debe hacer AWAIT antes de res.end() en Vercel Serverless, sino se corta la ejecución.
      try {
        const { riskFlag, reason } = auditResponseIntegrity(fullResponseText, availableCars);

        await saveChatLog({
          ip,
          sessionId,
          userMessage: lastUserMessage,
          aiResponse: fullResponseText,
          modelUsed: successfulModelName,
          riskFlag,
          metadata: {
            reasons: reason,
            carsCount: availableCars.length,
          },
        });
      } catch (auditError) {
        console.error('[Chat API] Error en auditoría o guardado en DB:', auditError);
      }
      
      res.end();
    } catch (streamingError) {
      console.error('[Chat API] Error durante el streaming:', streamingError);
      if (!res.headersSent) {
        return res.status(500).json({
          error: 'Hubo una interrupción en la respuesta. Por favor reintentá tu consulta.',
        });
      }
      res.write('\n\n[Lo siento, hubo un problema técnico completando la respuesta. Por favor consultanos por WhatsApp.]');
      res.end();
    }
  }),
});
