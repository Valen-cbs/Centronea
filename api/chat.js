import { waitUntil } from '@vercel/functions';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { chatRequestSchema } from './_schemas/chatSchemas.js';
import { saveChatLog } from './_repositories/chatLogsRepository.js';
import { auditResponseIntegrity } from './_lib/agentPrompt.js';
import { checkRateLimit } from './_lib/rateLimiter.js';
import { processChatStream, ChatServiceError } from './_services/chatService.js';

export const config = {
  maxDuration: 60,
};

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

    const { messages, sessionId, mode } = req.body;
    const isLive = mode === 'live' || sessionId === 'live-voice-session';
    const lastUserMessage = messages.filter((m) => m.role === 'user').slice(-1)[0]?.content || '';

    let streamData;
    try {
      // 2. Delegar la lógica de negocio al Servicio
      streamData = await processChatStream(messages, { sessionId, mode, isLive });
    } catch (error) {
      if (error instanceof ChatServiceError) {
        return res.status(error.status).json({
          error: error.message,
          fallbackToWhatsApp: error.fallbackToWhatsApp,
        });
      }
      console.error('[Chat API] Error en el servicio:', error);
      return res.status(500).json({ error: 'Error interno del servidor.' });
    }

    const { iterator, firstChunk, successfulModelName, availableCars } = streamData;

    // 3. Configurar cabeceras para Streaming HTTP
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Transfer-Encoding', 'chunked');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Model-Used', successfulModelName);
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    let fullResponseText = firstChunk;

    let clientAborted = false;
    if (typeof res.on === 'function') {
      res.on('close', () => {
        if (!res.writableEnded) {
          clientAborted = true;
        }
      });
    }

    try {
      if (firstChunk) {
        res.write(firstChunk);
      }

      while (true) {
        if (clientAborted || res.destroyed || res.writableEnded) {
          break;
        }

        const { value, done } = await iterator.next();
        if (done) break;

        if (clientAborted || res.destroyed || res.writableEnded) {
          break;
        }

        fullResponseText += value;
        res.write(value);
      }
      
      // 4. Terminar el stream inmediatamente hacia el cliente para latencia percibida óptima
      if (!res.writableEnded) {
        res.end();
      }

      // 5. Auditoría de Seguridad Post-Respuesta y Logging Asíncrono en Neon
      // Despachado en segundo plano con waitUntil de Vercel para no retener el ciclo de vida HTTP
      if (!clientAborted) {
        const logPromise = (async () => {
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
        })();

        try {
          waitUntil(logPromise);
        } catch {
          // En entornos locales o dev sin contexto serverless de Vercel, aguardar la promesa de forma segura
          await logPromise;
        }
      }
    } catch (streamingError) {
      if (clientAborted || streamingError?.code === 'ERR_STREAM_DESTROYED') {
        return;
      }
      console.error('[Chat API] Error durante el streaming:', streamingError);
      if (!res.headersSent) {
        return res.status(500).json({
          error: 'Hubo una interrupción en la respuesta. Por favor reintentá tu consulta.',
        });
      }
      if (!res.writableEnded) {
        res.write('\n\n[Lo siento, hubo un problema técnico completando la respuesta. Por favor consultanos por WhatsApp.]');
        res.end();
      }
    }
  }),
});
