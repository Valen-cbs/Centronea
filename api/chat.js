import { waitUntil } from '@vercel/functions';
import { once } from 'node:events';
import { createRouter, apiHandler } from './_lib/apiHandler.js';
import { chatRequestSchema } from './_schemas/chatSchemas.js';
import { saveChatLog } from './_repositories/chatLogsRepository.js';
import { auditResponseIntegrity } from './_lib/agentPrompt.js';
import { enforceRateLimit, getClientIp } from './_lib/rateLimiter.js';
import { processChatStream, ChatServiceError } from './_services/chatService.js';

export const config = { maxDuration: 60 };
export default createRouter({
  POST: apiHandler({ body: chatRequestSchema }, async (req, res) => {
    await enforceRateLimit(req, res, 'chat');
    const { messages, sessionId, mode } = req.body;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]);
    const onClose = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', onClose);
    let iterator;
    try {
      const result = await processChatStream(messages, { sessionId, isLive: mode === 'live' || sessionId === 'live-voice-session', signal });
      iterator = result.iterator;
      signal.throwIfAborted();
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      let fullResponseText = '';
      let chunk = result.firstChunk;
      while (true) {
        signal.throwIfAborted();
        fullResponseText += chunk;
        if (!res.write(chunk)) await once(res, 'drain', { signal });
        const next = await iterator.next();
        if (next.done) break;
        chunk = next.value;
      }
      res.end();
      const { riskFlag, reason } = auditResponseIntegrity(fullResponseText, result.availableCars);
      const log = saveChatLog({ ip: getClientIp(req), sessionId,
        userMessage: messages.at(-1).content, aiResponse: fullResponseText,
        modelUsed: result.successfulModelName, riskFlag,
        metadata: { reasons: reason, carsCount: result.availableCars.length },
      });
      try { waitUntil(log); } catch { await log; }
    } catch (error) {
      if (controller.signal.aborted) return;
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
      controller.abort();
      try { await iterator?.return?.(); } catch { /* La conexión puede estar cerrada. */ }
      res.off('close', onClose);
    }
  }),
});
