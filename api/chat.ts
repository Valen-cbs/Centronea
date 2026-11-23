import { waitUntil } from '@vercel/functions';
import { createResponseStream } from './_lib/responseStream.ts';
import { createRouter, apiHandler } from './_lib/apiHandler.ts';
import { chatRequestSchema } from './_schemas/chatSchemas.ts';
import { auditResponseIntegrity } from './_lib/agentPrompt.ts';
import { getClientIp } from './_lib/rateLimiter.ts';
import { processChatStream, logChatInteraction, ChatServiceError } from './_services/chatService.ts';

export const config = { maxDuration: 60 };
export default createRouter({
  POST: apiHandler({ body: chatRequestSchema, rateLimit: 'chat' }, async (req, res) => {
    const { messages, sessionId, currentCarId, inputMode } = req.body;
    const started = performance.now();
    const workflow = inputMode === 'voice' ? 'voiceChat' : 'chat';
    let firstTextMs: number | undefined;
    let completedMs: number | undefined;
    const connection = createResponseStream(res, 45000);
    const { signal } = connection;
    let iterator: AsyncIterator<string> | undefined;
    try {
      const result = await processChatStream(messages, {
        sessionId,
        currentCarId,
        inputMode,
        signal,
      });
      iterator = result.iterator;
      signal.throwIfAborted();
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-transform');
      res.setHeader('X-Accel-Buffering', 'no');
      const timing = [`chat-first-text;dur=${Math.round(performance.now() - started)}`];
      if (result.contextMs !== undefined) timing.push(`chat-context;dur=${result.contextMs}`);
      res.setHeader('Server-Timing', timing.join(', '));
      res.flushHeaders?.();
      let fullResponseText = '';
      let chunk = result.firstChunk;
      while (true) {
        signal.throwIfAborted();
        fullResponseText += chunk;
        await connection.write(chunk);
        firstTextMs ??= Math.round(performance.now() - started);
        const next = await iterator.next();
        if (next.done) break;
        chunk = next.value;
      }
      res.end();
      completedMs = Math.round(performance.now() - started);
      const { riskFlag, reason } = auditResponseIntegrity(fullResponseText, result.availableCars);
      const log = logChatInteraction({ ip: getClientIp(req), sessionId,
        userMessage: messages.at(-1)?.content, aiResponse: fullResponseText,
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
      console.info('[CentroAI Chat Request Latency]', {
        workflow, firstTextMs, totalMs: completedMs ?? Math.round(performance.now() - started),
        completed: completedMs !== undefined,
      });
      connection.abort();
      try { await iterator?.return?.(); } catch { /* La conexión puede estar cerrada. */ }
      connection.dispose();
    }
  }),
});
