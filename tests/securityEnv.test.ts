import { expect, it } from 'vitest';
import { assertServerOnlySecrets } from '../scripts/security-env.mts';

it('prevents accidental database and credential exposure in public Vite variables', () => {
  for (const key of ['VITE_NEON_DATABASE_URL', 'VITE_ADMIN_PASSWORD', 'VITE_GOOGLE_API_KEY', 'VITE_R2_SECRET_ACCESS_KEY', 'VITE_ADMIN_JWT_SECRET']) {
    expect(() => assertServerOnlySecrets({ [key]: 'sensitive-value' })).toThrow(key);
  }
  expect(() => assertServerOnlySecrets({ DATABASE_URL: 'private', VITE_ADMIN_REPORT_URL: 'https://example.com/report' })).not.toThrow();
});
