import { z } from 'zod';
import { aiPolicySchema } from '../../shared/aiPolicy.ts';

const revision = z.number().int().min(0).max(2147483646);
export const aiAdminAction = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('save-ai-policy'), revision, policy: aiPolicySchema }),
  z.strictObject({ action: z.literal('restore-ai-policy'), revision }),
  z.strictObject({ action: z.literal('run-catalog-review') }),
]);
