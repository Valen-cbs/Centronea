import { waitUntil } from '@vercel/functions';
import { createResponseStream } from './_lib/responseStream.js';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { chatRequestSchema } from './_schemas/chatSchemas.js';
import { auditResponseIntegrity } from './_lib/agentPrompt.js';
import { enforceRateLimit, getClientIp } from './_lib/rateLimiter.js';
import { processChatStream, logChatInteraction, ChatServiceError } from './_services/chatService.js';

export const config = { maxDuration: 60 };
export default createRouter({
  POST: apiHandler({ body: chatRequestSchema }, async (req, res) => {
    await enforceRateLimit(req, res, 'chat');
    const { messages, sessionId, mode, currentCarId } = req.body;
    const connection = createResponseStream(res, 45000);
    const { signal } = connection;
    let iterator;
    try {
      const result = await processChatStream(messages, {
        sessionId,
        isLive: mode === 'live' || sessionId === 'live-voice-session',
        currentCarId,
        signal,
      });
      iterator = result.iterator;
      signal.throwIfAborted();
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
      let fullResponseText = '';
      let chunk = result.firstChunk;
      while (true) {
        signal.throwIfAborted();
        fullResponseText += chunk;
        await connection.write(chunk);
        const next = await iterator.next();
        if (next.done) break;
        chunk = next.value;
      }
      res.end();
      const { riskFlag, reason } = auditResponseIntegrity(fullResponseText, result.availableCars);
      const log = logChatInteraction({ ip: getClientIp(req), sessionId,
        userMessage: messages.at(-1).content, aiResponse: fullResponseText,
        modelUsed: result.successfulModelName, riskFlag,
        metadata: { reasons: reason, carsCount: result.availableCars.length },
      });
      try { waitUntil(log); } catch { await log; }
    } catch (error) {
      if (connection.disconnected) return;
      if (!res.headersSent) {
        return res.status(error instanceof ChatServiceError ? error.status : 503).json({
          error: error instanceof ChatServiceError ? error.message : 'Hubo una interrupción. Reintentá tu consulta.',
          fallbackToWhatsApp: true,
        });
      }
      if (!res.writableEnded && !res.destroyed) {
        res.end('\n\n[La respuesta se interrumpió. Por favor reintentá tu consulta.]');
      }
    } finally {
      connection.abort();
      try { await iterator?.return?.(); } catch { /* La conexión puede estar cerrada. */ }
      connection.dispose();
    }
  }),
});
