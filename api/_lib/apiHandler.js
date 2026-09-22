import { ZodError } from 'zod';
import { verifyToken } from './auth.js';

import { HttpError } from './httpError.js';
export { HttpError } from './httpError.js';

/**
 * Envoltorio para funciones Serverless que gestiona:
 * - Autenticación JWT opcional (auth: true)
 * - Validación y sanitización de entrada con Zod (body, query)
 * - Manejo global de excepciones (ZodError -> 400, HttpError -> status, otros -> 500)
 */
export function apiHandler(optionsOrFn, maybeFn) {
  const isFunction = typeof optionsOrFn === 'function';
  const options = isFunction ? {} : (optionsOrFn || {});
  const fn = isFunction ? optionsOrFn : maybeFn;

  if (typeof fn !== 'function') {
    throw new Error('apiHandler requiere una función controladora.');
  }

  return async function (req, res) {
    res.setHeader('Cache-Control', 'no-store');
    try {
      // 1. Verificación de Autenticación
      if (options.auth) {
        try {
          await verifyToken(req);
        } catch {
          return res.status(401).json({ error: 'No autorizado' });
        }
      }

      // 2. Validación de Query Params
      if (options.query) {
        req.query = options.query.parse(req.query || {});
      }

      // 3. Validación de Body
      if (options.body) {
        req.body = options.body.parse(req.body || {});
      }

      // 4. Ejecución del Handler
      return await fn(req, res);
    } catch (err) {
      if (res.headersSent) {
        if (!res.writableEnded) res.end();
        return;
      }
      // Errores de Validación (Zod)
      if (err instanceof ZodError) {
        const firstIssue = err.issues[0];
        const message = firstIssue ? firstIssue.message : 'Datos inválidos en la petición.';
        return res.status(400).json({
          error: message,
          issues: err.issues.map((i) => ({
            field: i.path.join('.'),
            message: i.message,
          })),
        });
      }

      // Errores HTTP explícitos
      if (err instanceof HttpError) {
        return res.status(err.status).json({ error: err.message });
      }

      // Errores no controlados
      console.error(`[API Error] ${req.method} ${req.url || ''}:`, err);
      return res.status(500).json({
        error: 'Error interno del servidor.',
      });
    }
  };
}

/**
 * Enrutador por método HTTP (GET, POST, PUT, DELETE, etc.).
 * Retorna 405 Method Not Allowed si el método no está soportado.
 */
export function createRouter(routes) {
  return async function (req, res) {
    let handler = routes[req.method];
    if (!handler && req.method === 'HEAD' && typeof routes.GET === 'function') {
      handler = routes.GET;
    }
    if (typeof handler !== 'function') {
      res.setHeader('Allow', Object.keys(routes).join(', '));
      res.setHeader('Cache-Control', 'no-store');
      return res.status(405).json({ error: `Método ${req.method} no permitido` });
    }
    return await handler(req, res);
  };
}
