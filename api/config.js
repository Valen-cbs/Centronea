import { neon } from '@neondatabase/serverless';
import { jwtVerify } from 'jose';

function getSql() {
  const url = process.env.DATABASE_URL || process.env.VITE_NEON_DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL no configurada');
  return neon(url);
}

async function verifyToken(req) {
  const header = req.headers['authorization'] ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new Error('Token faltante');
  const secret = new TextEncoder().encode(process.env.ADMIN_JWT_SECRET);
  await jwtVerify(token, secret);
}

/**
 * GET  /api/config          → devuelve configuración pública (sin auth)
 * PUT  /api/config          → actualiza un valor (requiere JWT)
 */
export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  const sql = getSql();

  // GET: devolver configuración pública
  if (req.method === 'GET') {
    try {
      const rows = await sql`SELECT clave, valor FROM configuracion`;
      const config = Object.fromEntries(rows.map((r) => [r.clave, r.valor]));
      return res.status(200).json(config);
    } catch (err) {
      console.error('Error en GET /api/config:', err);
      return res.status(500).json({ error: 'Error interno al obtener configuración.' });
    }
  }

  // PUT: actualizar un valor (protegido)
  if (req.method === 'PUT') {
    try {
      await verifyToken(req);
    } catch {
      return res.status(401).json({ error: 'No autorizado' });
    }

    const { clave, valor } = req.body ?? {};

    if (!clave || valor === undefined || valor === null || String(valor).trim() === '') {
      return res.status(400).json({ error: 'Clave y valor son requeridos.' });
    }

    // Validar que el valor sea un número si la clave es la cotización
    if (clave === 'usd_to_ars_rate') {
      const parsed = Number(valor);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        return res.status(400).json({ error: 'La cotización debe ser un número mayor a 0.' });
      }
    }

    try {
      await sql`
        INSERT INTO configuracion (clave, valor, actualizado_en)
        VALUES (${clave}, ${String(valor)}, now())
        ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, actualizado_en = now()
      `;
      return res.status(200).json({ ok: true });
    } catch (err) {
      console.error('Error en PUT /api/config:', err);
      return res.status(500).json({ error: 'Error interno al guardar configuración.' });
    }
  }

  return res.status(405).json({ error: 'Método no permitido' });
}
