import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { SignJWT, type JWTPayload } from 'jose';
import { verifyToken } from '../../api/_lib/auth.js';

const secret = 'a-random-test-secret-of-at-least-32-bytes';
const now = Math.floor(Date.now() / 1000);
const claims = { iss: 'centronea', aud: 'centronea-admin', sub: 'admin', iat: now, exp: now + 3600 };
beforeEach(() => vi.stubEnv('ADMIN_JWT_SECRET', secret));
afterEach(() => vi.unstubAllEnvs());

async function request(payload: JWTPayload, signingSecret = secret) {
  const token = await new SignJWT(payload).setProtectedHeader({ alg: 'HS256' })
    .sign(new TextEncoder().encode(signingSecret));
  return { headers: { authorization: `Bearer ${token}` } };
}

it('accepts only the administrative token context', async () => {
  await expect(verifyToken(await request(claims))).resolves.toBeUndefined();
});

it.each([
  { iss: 'another-app' }, { aud: 'public-api' }, { sub: 'visitor' },
  { exp: now - 1 }, { exp: now + 86400 }, { iat: now + 1000 },
  { iat: undefined }, { exp: undefined }, { iss: undefined }, { aud: undefined },
])('rejects invalid token claims: %j', async override => {
  await expect(verifyToken(await request({ ...claims, ...override }))).rejects.toThrow();
});

it('rejects forged, malformed, oversized and array authorization values', async () => {
  await expect(verifyToken(await request(claims, 'attacker-key'))).rejects.toThrow();
  for (const authorization of ['Bearer malformed', `Bearer ${'x'.repeat(5000)}`, ['Bearer fake'], '']) {
    // La lista simula una cabecera malformada que el tipo HTTP habitual no admite.
    await expect(Reflect.apply(verifyToken, undefined, [{ headers: { authorization } }])).rejects.toThrow();
  }
});

it('fails closed with a weak signing secret', async () => {
  vi.stubEnv('ADMIN_JWT_SECRET', 'weak');
  await expect(verifyToken(await request(claims, 'weak'))).rejects.toThrow();
});
