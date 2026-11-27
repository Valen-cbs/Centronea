import { createHash } from 'node:crypto';
import { carIdSchema } from '../../shared/carSchemas.ts';
import type { AdminOperation } from '../_repositories/adminOperationRepository.ts';
import { ADMIN_OPERATION_CLOCK_SKEW_MS, ADMIN_OPERATION_LIFETIME_MS, adminOperationTimestamp } from '../../shared/adminOperationLifetime.ts';
import { HttpError } from './httpError.ts';

export function assertOperationAge(id: string) {
  const issued = adminOperationTimestamp(id);
  if (issued === undefined) return;
  const age = Date.now() - issued;
  if (age > ADMIN_OPERATION_LIFETIME_MS) throw new HttpError(410, 'El cambio venció. Revisá el dato actual antes de guardarlo de nuevo.');
  if (age < -ADMIN_OPERATION_CLOCK_SKEW_MS) throw new HttpError(400, 'La fecha del dispositivo está adelantada.');
}

export function readAdminOperation(header: unknown, action: string, data: unknown): AdminOperation | undefined {
  if (header === undefined) return undefined;
  const id = carIdSchema.parse(header);
  assertOperationAge(id);
  return {
    id,
    fingerprint: createHash('sha256').update(JSON.stringify([action, data])).digest('hex'),
  };
}
