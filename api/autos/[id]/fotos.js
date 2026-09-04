import { neon } from '@neondatabase/serverless';

function getSql() {
  const url = process.env.DATABASE_URL || process.env.VITE_NEON_DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL no configurada');
  return neon(url, { disableWarningInBrowsers: true });
}

export default async function handler(req, res) {
  const { id } = req.query;
  if (!id) return res.status(400).json({ error: 'ID de vehículo requerido' });

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  try {
    const sql = getSql();
    const rows = await sql`SELECT fotos FROM autos WHERE id = ${id} LIMIT 1`;
    const rawFotos = rows[0]?.fotos;

    let fotos = [];
    if (Array.isArray(rawFotos)) {
      fotos = rawFotos;
    } else if (typeof rawFotos === 'string') {
      try {
        const parsed = JSON.parse(rawFotos);
        fotos = Array.isArray(parsed) ? parsed : [rawFotos];
      } catch {
        fotos = [rawFotos];
      }
    }

    return res.status(200).json({ fotos });
  } catch (err) {
    console.error('Error en /api/autos/[id]/fotos GET:', err);
    return res.status(500).json({ error: err.message || 'Error al obtener fotos' });
  }
}
