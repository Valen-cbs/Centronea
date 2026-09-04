import { neon } from '@neondatabase/serverless';
import { jwtVerify } from 'jose';

function getSql() {
  const url = process.env.DATABASE_URL || process.env.VITE_NEON_DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL no configurada');
  return neon(url, { disableWarningInBrowsers: true });
}

async function verifyToken(req) {
  const jwtSecret = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET;
  if (!jwtSecret) throw new Error('JWT_SECRET no configurado');

  const auth = req.headers.authorization ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) throw new Error('No autorizado');

  const secret = new TextEncoder().encode(jwtSecret);
  await jwtVerify(token, secret);
}

export default async function handler(req, res) {
  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'ID de vehículo requerido' });

  const sql = getSql();

  // GET: Obtener detalle del auto
  if (req.method === 'GET') {
    try {
      const rows = await sql`
        SELECT
          id, marca, modelo, anio, kilometros, precio, precio_ars,
          descripcion, estado, fotos
        FROM autos
        WHERE id = ${id}
        LIMIT 1
      `;

      if (!rows[0]) {
        return res.status(404).json({ error: 'Vehículo no encontrado' });
      }

      res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
      return res.status(200).json(rows[0]);
    } catch (err) {
      console.error('Error en /api/autos/[id] GET:', err);
      return res.status(500).json({ error: 'Error interno al obtener vehículo.' });
    }
  }

  // PUT: Actualizar vehículo (Protegido)
  if (req.method === 'PUT') {
    try {
      await verifyToken(req);
    } catch {
      return res.status(401).json({ error: 'No autorizado' });
    }

    const { marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado, fotos } = req.body ?? {};

    if (!marca || !modelo || !anio) {
      return res.status(400).json({ error: 'Marca, modelo y año son obligatorios.' });
    }

    try {
      const fotosArray = Array.isArray(fotos) ? fotos : [];
      await sql`
        UPDATE autos
        SET
          marca = ${marca.trim()},
          modelo = ${modelo.trim()},
          anio = ${Number(anio)},
          kilometros = ${kilometros ? Number(kilometros) : null},
          precio = ${precio ? Number(precio) : null},
          precio_ars = ${precio_ars ? Number(precio_ars) : null},
          descripcion = ${(descripcion || '').trim()},
          estado = ${estado || 'Usado'},
          fotos = ${fotosArray}
        WHERE id = ${id}
      `;

      return res.status(200).json({ ok: true });
    } catch (err) {
      console.error('Error en /api/autos/[id] PUT:', err);
      return res.status(500).json({ error: 'Error interno al actualizar vehículo.' });
    }
  }

  // DELETE: Eliminar vehículo (Protegido)
  if (req.method === 'DELETE') {
    try {
      await verifyToken(req);
    } catch {
      return res.status(401).json({ error: 'No autorizado' });
    }

    try {
      await sql`DELETE FROM autos WHERE id = ${id}`;
      return res.status(200).json({ ok: true });
    } catch (err) {
      console.error('Error en /api/autos/[id] DELETE:', err);
      return res.status(500).json({ error: 'Error interno al eliminar vehículo.' });
    }
  }

  return res.status(405).json({ error: 'Método no permitido' });
}
