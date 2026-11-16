import { jwtVerify } from 'jose';

export const ADMIN_TOKEN_ISSUER = 'centronea';
export const ADMIN_TOKEN_AUDIENCE = 'centronea-admin';

export async function verifyToken(req) {
  const jwtSecret = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET;
  if (!jwtSecret || new TextEncoder().encode(jwtSecret).length < 32) throw new Error('Secreto JWT inválido');

  const auth = req.headers.authorization ?? '';
  const token = typeof auth === 'string' && auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token || token.length > 4096) throw new Error('No autorizado');

  const secret = new TextEncoder().encode(jwtSecret);
  const { payload } = await jwtVerify(token, secret, {
    algorithms: ['HS256'], issuer: ADMIN_TOKEN_ISSUER, audience: ADMIN_TOKEN_AUDIENCE,
    subject: 'admin', requiredClaims: ['exp', 'iat', 'sub'], maxTokenAge: '12h',
  });
  if (payload.exp <= payload.iat || payload.exp - payload.iat > 43200) throw new Error('Duración de sesión inválida');
}
