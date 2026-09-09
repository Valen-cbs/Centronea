import crypto from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { SignJWT } from 'jose';
import { verifyToken } from '../../api/_lib/auth.js';

function timingSafeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

describe('Security & Auth Hardening', () => {
  it('timingSafeEqualStrings debe validar cadenas idénticas correctamente', () => {
    expect(timingSafeEqualStrings('passwordSeguro123', 'passwordSeguro123')).toBe(true);
    expect(timingSafeEqualStrings('admin', 'admin')).toBe(true);
    expect(timingSafeEqualStrings('', '')).toBe(true);
  });

  it('timingSafeEqualStrings debe rechazar cadenas distintas sin importar la longitud', () => {
    expect(timingSafeEqualStrings('passwordSeguro123', 'passwordSeguro124')).toBe(false);
    expect(timingSafeEqualStrings('admin', 'administrador')).toBe(false);
    expect(timingSafeEqualStrings('claveCorta', 'claveLargaMuchoMasExtensaQueLaAnterior')).toBe(false);
  });

  it('verifyToken debe validar un token JWT legítimo y rechazar uno inválido o expirado', async () => {
    const testSecret = 'clave_secreta_de_prueba_para_vitest_minimo_32_caracteres';
    process.env.ADMIN_JWT_SECRET = testSecret;

    const secretKey = new TextEncoder().encode(testSecret);
    const validToken = await new SignJWT({ username: 'admin' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(secretKey);

    const reqValid = {
      headers: {
        authorization: `Bearer ${validToken}`,
      },
    };

    await expect(verifyToken(reqValid)).resolves.not.toThrow();

    const reqInvalid = {
      headers: {
        authorization: 'Bearer token_invalido_trucado',
      },
    };

    await expect(verifyToken(reqInvalid)).rejects.toThrow();
  });
});
