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

    const { messages, sessionId } = req.body;
    const lastUserMessage = messages.filter((m) => m.role === 'user').slice(-1)[0]?.content || '';

    let streamData;
    try {
      // 2. Delegar la lógica de negocio al Servicio
      streamData = await processChatStream(messages);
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
      
      // 4. Auditoría de Seguridad Post-Respuesta y Logging Asíncrono en Neon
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
