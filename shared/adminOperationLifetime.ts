export const ADMIN_OPERATION_LIFETIME_MS = 30 * 86_400_000;
export const ADMIN_OPERATION_CLOCK_SKEW_MS = 300_000;
// Los recibos permanecen disponibles después del último envío permitido.
export const ADMIN_OPERATION_RECEIPT_RETENTION_MS = ADMIN_OPERATION_LIFETIME_MS + 7 * 86_400_000;

export function adminOperationTimestamp(id: string) {
  return id[14] === '7' ? Number.parseInt(id.slice(0, 8) + id.slice(9, 13), 16) : undefined;
}
