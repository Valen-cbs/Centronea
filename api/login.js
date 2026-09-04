import { SignJWT } from 'jose';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  const { username, password } = req.body ?? {};

  const validUser = process.env.ADMIN_USERNAME || 'miguel';
  const validPass = process.env.ADMIN_PASSWORD || 'meolvide01';
  const jwtSecret = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET;

  if (!jwtSecret) {
    return res.status(500).json({ error: 'Configuración de servidor incompleta (JWT)' });
  }

  if (
    typeof username !== 'string' ||
    typeof password !== 'string' ||
    username.trim().toLowerCase() !== validUser.trim().toLowerCase() ||
    password !== validPass
  ) {
    return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
  }

  try {
    const secret = new TextEncoder().encode(jwtSecret);
    const token = await new SignJWT({ username: validUser })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('12h')
      .sign(secret);

    return res.status(200).json({ token, username: validUser });
  } catch (err) {
    console.error('Error generando JWT:', err);
    return res.status(500).json({ error: 'No se pudo generar la sesión' });
  }
}
