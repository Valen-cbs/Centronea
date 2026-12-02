import { api, ApiError } from '../lib/apiClient.js';
import type { AiPolicy, AiUsageDay, CatalogReport, ModelListing, PolicyRevision } from '../../shared/aiPolicy.js';

const path = '/api/config';
const scope = { scope: 'admin' } as const;

export class AiPolicyConflictError extends Error {}

async function writePolicy(command: { action: 'save-ai-policy'; revision: number; policy: AiPolicy } |
  { action: 'restore-ai-policy'; revision: number }): Promise<PolicyRevision> {
  try {
    return await api.post<PolicyRevision>(path, command);
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) throw new AiPolicyConflictError(error.message, { cause: error });
    throw error;
  }
}

export const adminAiModels = {
  readPolicy: () => api.get<PolicyRevision>(path, { ...scope, view: 'ai-policy' }),
  listModels: ({ refresh = false } = {}) =>
    api.get<ModelListing[]>(path, { ...scope, view: 'ai-models', ...(refresh ? { refresh: 1 } : {}) }),
  readReport: () => api.get<CatalogReport | null>(path, { ...scope, view: 'ai-report' }),
  readUsage: () => api.get<AiUsageDay[]>(path, { ...scope, view: 'ai-usage' }),
  reviewCatalog: () => api.post<CatalogReport | null>(path, { action: 'run-catalog-review' }),
  savePolicy: (revision: number, policy: AiPolicy) => writePolicy({ action: 'save-ai-policy', revision, policy }),
  restorePolicy: (revision: number) => writePolicy({ action: 'restore-ai-policy', revision }),
};
