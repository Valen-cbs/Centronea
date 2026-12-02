import { waitUntil } from '@vercel/functions';
import { defaultAiPolicy, modelKey } from '../../shared/aiPolicy.ts';
import type { AiPolicy, AiWorkflow } from '../../shared/aiPolicy.ts';
import { invalidateData, rememberData } from '../_lib/dataCache.ts';
import { withAbort } from '../_lib/abort.ts';
import { getPolicyRevision } from '../_repositories/aiOperationsRepository.ts';

const namespace = 'ai-model-policy';
const POLICY_TTL_SECONDS = 20;
const MAX_INTERACTIVE_POLICY_AGE_MS = 60_000;
let lastKnown = defaultAiPolicy;
let lastReadAt: number | undefined;
let pendingPolicy: Promise<AiPolicy> | undefined;

function refreshPolicyInBackground(request: Promise<AiPolicy>) {
  const settled = request.catch(() => {});
  try { waitUntil(settled); } catch { /* Desarrollo local. */ }
}

export async function getRuntimeAiPolicy({ interactive = false } = {}): Promise<AiPolicy> {
  const age = lastReadAt === undefined ? Infinity : Date.now() - lastReadAt;
  if (interactive && age < POLICY_TTL_SECONDS * 1000) return lastKnown;
  const background = interactive && age < MAX_INTERACTIVE_POLICY_AGE_MS;
  if (!pendingPolicy) {
    const request = rememberData(namespace, {}, async () => ({
      policy: (await getPolicyRevision()).policy,
      readAt: Date.now(),
    }), { ttlSeconds: POLICY_TTL_SECONDS }).then(({ policy, readAt }) => {
      if (pendingPolicy !== request) return lastKnown;
      lastKnown = policy;
      lastReadAt = readAt;
      return policy;
    }).finally(() => {
      if (pendingPolicy === request) pendingPolicy = undefined;
    });
    pendingPolicy = request;
    if (background) refreshPolicyInBackground(request);
  }
  if (background) {
    // Puede haberse iniciado desde otro flujo que sí espera la lectura.
    void pendingPolicy.catch(() => {});
    return lastKnown;
  }
  try {
    return await withAbort(pendingPolicy, AbortSignal.timeout(3500));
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
  lastReadAt = Date.now();
  pendingPolicy = undefined;
  invalidateData(namespace);
}
