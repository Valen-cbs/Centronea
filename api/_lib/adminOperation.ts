import { createHash } from 'node:crypto';
import { carIdSchema } from '../../shared/carSchemas.ts';
import type { AdminOperation } from '../_repositories/adminOperationRepository.ts';

export function readAdminOperation(header: unknown, action: string, data: unknown): AdminOperation | undefined {
  if (header === undefined) return undefined;
  return {
    id: carIdSchema.parse(header),
    fingerprint: createHash('sha256').update(JSON.stringify([action, data])).digest('hex'),
  };
}
