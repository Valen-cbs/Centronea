import { defaultAiPolicy, modelKey } from '../../shared/aiPolicy.ts';
import type { AiPolicy, AiWorkflow } from '../../shared/aiPolicy.ts';
import { invalidateData, rememberData } from '../_lib/dataCache.ts';
import { withAbort } from '../_lib/abort.ts';
import { getPolicyRevision } from '../_repositories/aiOperationsRepository.ts';
import { waitUntil } from '@vercel/functions';

const namespace = 'ai-model-policy';
let lastKnown = defaultAiPolicy;

export async function getRuntimeAiPolicy({ allowStale = false } = {}): Promise<AiPolicy> {
  if (process.env.VITEST) return defaultAiPolicy;
  try {
    // Ante un arranque frío el chat conserva su presupuesto de primer texto.
    const pending = rememberData(namespace, {}, async () => (await getPolicyRevision()).policy, { ttlSeconds: 20 })
      .then(policy => { lastKnown = policy; return policy; });
    if (allowStale) {
      const refresh = pending.catch(() => lastKnown);
      try { waitUntil(refresh); } catch { /* En local la lectura puede continuar sin waitUntil. */ }
      return lastKnown;
    }
    return await withAbort(pending, AbortSignal.timeout(3500));
  } catch {
    return lastKnown;
  }
}

export function modelsFor(workflow: AiWorkflow, policy: AiPolicy) {
  return [...new Map(policy.routes[workflow].map(profile => {
    const model = policy.profiles[profile];
    return [modelKey(model), model] as const;
  })).values()];
}

export function refreshRuntimeAiPolicy(policy: AiPolicy) {
  lastKnown = policy;
  invalidateData(namespace);
}
