import crypto from 'node:crypto';
import { SignJWT } from 'jose';
import { createRouter, apiHandler, HttpError } from './_lib/apiHandler.ts';
import { enforceRateLimit } from './_lib/rateLimiter.ts';
import { reserveLoginAttempt } from './_lib/loginProtection.ts';
import { loginSchema } from './_schemas/authSchemas.ts';
import { ADMIN_TOKEN_ISSUER, ADMIN_TOKEN_AUDIENCE } from './_lib/auth.ts';

export function timingSafeEqualStrings(a: unknown, b: unknown): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export default createRouter({
  POST: apiHandler(async (req, res) => {
    const releaseAttempt = await reserveLoginAttempt(req, res);
    await enforceRateLimit(req, res, 'login');
    const { username, password } = loginSchema.parse(req.body || {});

    const validUser = process.env.ADMIN_USERNAME;
    const validPass = process.env.ADMIN_PASSWORD;
    const jwtSecret = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET;

    if (!validUser || !validPass || !jwtSecret || new TextEncoder().encode(jwtSecret).length < 32) {
      console.error(
        'Login: faltan variables de entorno críticas (ADMIN_USERNAME, ADMIN_PASSWORD o ADMIN_JWT_SECRET)'
      );
      throw new HttpError(500, 'Configuración de servidor incompleta.');
    }

    // 2. Validación de credenciales en tiempo constante (resistente a timing attacks)
    const userMatches = timingSafeEqualStrings(
      username.trim().toLowerCase(),
      validUser.trim().toLowerCase()
    );
    const passMatches = timingSafeEqualStrings(password, validPass);

    if (!userMatches || !passMatches) {
      throw new HttpError(401, 'Usuario o contraseña incorrectos.');
    }

    // 3. Generación de Token JWT
    const secret = new TextEncoder().encode(jwtSecret);
    const token = await new SignJWT({ username: validUser })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(ADMIN_TOKEN_ISSUER)
      .setAudience(ADMIN_TOKEN_AUDIENCE)
      .setSubject('admin')
      .setIssuedAt()
      .setExpirationTime('12h')
      .sign(secret);

    await releaseAttempt();
    return res.status(200).json({ token, username: validUser });
  }),
});
