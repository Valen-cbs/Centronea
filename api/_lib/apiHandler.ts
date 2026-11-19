import { ZodError } from 'zod';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyToken } from './auth.ts';
import { enforceRateLimit } from './rateLimiter.ts';
import type { RateLimitScope } from './rateLimiter.ts';

import { HttpError } from './httpError.ts';
export { HttpError } from './httpError.ts';

type RawQuery = Record<string, string | string[] | undefined>;

export interface ApiRequest<Body = unknown, Query = RawQuery | undefined>
  extends Pick<IncomingMessage, 'method' | 'url' | 'headers' | 'socket'> {
  body?: Body;
  query?: Query;
}

export interface ApiResponse extends ServerResponse {
  status(code: number): ApiResponse;
  json(value: unknown): void;
  send(value: string | Buffer): void;
  redirect(code: number, location: string): void;
}

export type ApiRoute = (req: ApiRequest, res: ApiResponse) => unknown;

type BoundaryHandler<Body, Query> = (
  req: ApiRequest<Body, Query> & { body: Body; query: Query }, res: ApiResponse,
) => unknown;

interface HandlerOptions<Body, Query> {
  auth?: boolean;
  rateLimit?: RateLimitScope;
  query?: { parse(value: unknown): Query };
  body?: { parse(value: unknown): Body };
}

/**
 * Envoltorio para funciones Serverless que gestiona:
 * - Autenticación JWT opcional (auth: true)
 * - Validación y sanitización de entrada con Zod (body, query)
 * - Manejo global de excepciones (ZodError -> 400, HttpError -> status, otros -> 500)
 */
export function apiHandler(fn: ApiRoute): ApiRoute;
export function apiHandler<Body = unknown, Query = RawQuery | undefined>(
  options: HandlerOptions<Body, Query>, fn: BoundaryHandler<Body, Query>,
): ApiRoute;
export function apiHandler<Body, Query>(
  optionsOrFn: HandlerOptions<Body, Query> | ApiRoute, maybeFn?: BoundaryHandler<Body, Query>,
): ApiRoute {
  const isFunction = typeof optionsOrFn === 'function';
  const options = isFunction ? {} : (optionsOrFn || {});
  const fn = isFunction ? optionsOrFn : maybeFn;

  if (typeof fn !== 'function') {
    throw new Error('apiHandler requiere una función controladora.');
  }

  return async function (req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    // Las respuestas con credenciales nunca participan del caché compartido.
    if (options.auth || req.headers?.authorization) {
      res.setHeader('CDN-Cache-Control', 'no-store');
      res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
    }
    try {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method ?? '') && req.headers?.['sec-fetch-site'] === 'cross-site') {
        throw new HttpError(403, 'Origen de solicitud no permitido.');
      }
      // 1. Verificación de Autenticación
      if (options.auth) {
        try {
          await verifyToken(req);
        } catch {
          return res.status(401).json({ error: 'No autorizado' });
        }
      }

      // Contar antes de recorrer cuerpos grandes o consultar proveedores.
      if (options.rateLimit) await enforceRateLimit(req, res, options.rateLimit);

      // Zod valida las propiedades que el controlador recibe tipadas.
      const validated = req as ApiRequest<Body, Query> & { body: Body; query: Query };
      if (options.query) {
        validated.query = options.query.parse(req.query || {});
      }

      // 3. Validación de Body
      if (options.body) {
        validated.body = options.body.parse(req.body || {});
      }

      // 4. Ejecución del Handler
      if (typeof optionsOrFn === 'function') return await optionsOrFn(req, res);
      return await maybeFn!(validated, res);
    } catch (err) {
      if (res.headersSent) {
        if (!res.writableEnded) res.end();
        return;
      }
      if (!String(res.getHeader?.('Cache-Control') || '').includes('no-store')) {
        res.setHeader('Cache-Control', 'no-store');
      }
      res.setHeader('CDN-Cache-Control', 'no-store');
      res.setHeader('Vercel-CDN-Cache-Control', 'no-store');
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

      // Errores de base de datos (PostgreSQL / Neon)
      if (typeof err === 'object' && err !== null && 'code' in err &&
          typeof err.code === 'string' && /^\d{5}$/.test(err.code)) {
        console.error(`[API DB Error] ${req.method} ${req.url || ''}:`, err);
        const dbError = mapDatabaseError(err.code, 'column' in err ? err.column : undefined);
        return res.status(dbError.status).json({ error: dbError.message });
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
 * Traduce códigos de error SQL de PostgreSQL a mensajes claros para el operador,
 * evitando exponer datos sensibles o cadenas de conexión.
 */
function mapDatabaseError(code: string, column: unknown) {
  switch (code) {
    case '23503': // foreign_key_violation
      return { status: 409, message: 'No se pudo completar la operación: un recurso relacionado no existe o fue eliminado.' };
    case '23505': // unique_violation
      return { status: 409, message: 'Ya existe un registro con esos datos. Verificá que no esté duplicado.' };
    case '23502': // not_null_violation
      return { status: 400, message: `Falta un dato obligatorio${column ? ` (${String(column)})` : ''}.` };
    case '23514': // check_violation
      return { status: 400, message: 'Uno de los valores enviados no cumple las restricciones permitidas.' };
    case '08000':
    case '08001':
    case '08003':
    case '08006': // connection errors
      return { status: 503, message: 'La base de datos no está disponible en este momento. Intentá de nuevo en unos segundos.' };
    case '57014': // query_canceled (timeout)
      return { status: 504, message: 'La consulta tardó demasiado tiempo. Intentá de nuevo.' };
    default:
      return { status: 500, message: 'No se pudo completar la operación. Reintentá en unos instantes.' };
  }
}

/**
 * Enrutador por método HTTP (GET, POST, PUT, DELETE, etc.).
 * Retorna 405 Method Not Allowed si el método no está soportado.
 */
export function createRouter(routes: Partial<Record<string, ApiRoute>>): ApiRoute {
  return async function (req, res) {
    const method = req.method ?? '';
    let handler = Object.hasOwn(routes, method) ? routes[method] : undefined;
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
