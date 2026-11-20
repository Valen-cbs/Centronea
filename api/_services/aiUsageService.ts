import { waitUntil } from '@vercel/functions';
import type { LanguageModelUsage } from 'ai';
import type { AiWorkflow } from '../../shared/aiPolicy.ts';
import { insertAiAttempt } from '../_repositories/aiOperationsRepository.ts';
import type { AiAttemptRecord } from '../_repositories/aiOperationsRepository.ts';

export function beginAiAttempt(workflow: AiWorkflow, name: string, attempt: number) {
  const started = performance.now();
  const [provider, id] = name.split(':', 2);
  let recorded = false;
  let firstMs: number | undefined;
  let usage: LanguageModelUsage | undefined;
  return {
    first: () => { firstMs ??= Math.round(performance.now() - started); },
    usage: (data?: LanguageModelUsage) => { usage = data; },
    finish(outcome: AiAttemptRecord['outcome'], error?: unknown, audioSeconds?: number) {
      if (recorded || process.env.VITEST || !id || (provider !== 'google' && provider !== 'groq')) return;
      recorded = true;
      const code = error && typeof error === 'object' && 'statusCode' in error ? Number(error.statusCode) : NaN;
      const status = Number.isInteger(code) && code >= 100 && code <= 599 ? code : null;
      const write = insertAiAttempt({ workflow, provider, id, attempt, outcome, status, ms: Math.round(performance.now() - started),
        firstMs, input: usage?.inputTokens, output: usage?.outputTokens,
        cached: usage?.inputTokenDetails?.cacheReadTokens, reasoning: usage?.outputTokenDetails?.reasoningTokens, audioSeconds,
      }).catch(() => { console.warn('[AI usage] No se pudo registrar un intento.'); });
      try { waitUntil(write); } catch { /* Desarrollo local. */ }
    },
  };
}
