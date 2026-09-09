import crypto from 'node:crypto';
import { SignJWT } from 'jose';
import { createRouter, apiHandler, HttpError } from './_lib/apiHandler.js';
import { checkLoginRateLimit } from './_lib/rateLimiter.js';
import { loginSchema } from './_schemas/authSchemas.js';

function timingSafeEqualStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export default createRouter({
  POST: apiHandler({ body: loginSchema }, async (req, res) => {
    const forwarded = req.headers['x-forwarded-for'];
    const clientIp =
      (typeof forwarded === 'string'
        ? forwarded.split(',')[0].trim()
        : req.socket?.remoteAddress) || 'anonymous';

    // 1. Verificación de Rate Limiting (Máximo 5 intentos por minuto)
    const rateLimit = await checkLoginRateLimit(clientIp);
    if (!rateLimit.success) {
      res.setHeader('Retry-After', String(rateLimit.reset || 60));
      throw new HttpError(
        429,
        'Demasiados intentos de inicio de sesión. Por favor, intentá nuevamente en un minuto.'
      );
    }

    const { username, password } = req.body;

    const validUser = process.env.ADMIN_USERNAME;
    const validPass = process.env.ADMIN_PASSWORD;
    const jwtSecret = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET;

    if (!validUser || !validPass || !jwtSecret) {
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
      // Retardo defensivo contra bots automatizados
      await new Promise((resolve) => setTimeout(resolve, 500));
      throw new HttpError(401, 'Usuario o contraseña incorrectos.');
    }

    // 3. Generación de Token JWT
    const secret = new TextEncoder().encode(jwtSecret);
    const token = await new SignJWT({ username: validUser })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('12h')
      .sign(secret);

    return res.status(200).json({ token, username: validUser });
  }),
});
