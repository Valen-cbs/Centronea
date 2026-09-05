import { SignJWT } from 'jose';
import { createRouter, apiHandler, HttpError } from './_lib/apiHandler.js';
import { loginSchema } from './_schemas/authSchemas.js';

export default createRouter({
  POST: apiHandler({ body: loginSchema }, async (req, res) => {
    const { username, password } = req.body;

    const validUser = process.env.ADMIN_USERNAME;
    const validPass = process.env.ADMIN_PASSWORD;
    const jwtSecret = process.env.ADMIN_JWT_SECRET;

    if (!validUser || !validPass || !jwtSecret) {
      console.error(
        'Login: faltan variables de entorno críticas (ADMIN_USERNAME, ADMIN_PASSWORD o ADMIN_JWT_SECRET)'
      );
      throw new HttpError(500, 'Configuración de servidor incompleta.');
    }

    if (
      username.trim().toLowerCase() !== validUser.trim().toLowerCase() ||
      password !== validPass
    ) {
      // Retardo artificial para frenar ataques de fuerza bruta automatizados
      await new Promise((resolve) => setTimeout(resolve, 500));
      throw new HttpError(401, 'Usuario o contraseña incorrectos.');
    }

    const secret = new TextEncoder().encode(jwtSecret);
    const token = await new SignJWT({ username: validUser })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('12h')
      .sign(secret);

    return res.status(200).json({ token, username: validUser });
  }),
});
