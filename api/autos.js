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

/** Lee la cotización USD→ARS desde la tabla configuracion. Fallback: 1450. */
async function getUsdRate(sql) {
  try {
    const rows = await sql`SELECT valor FROM configuracion WHERE clave = 'usd_to_ars_rate' LIMIT 1`;
    const rate = Number(rows[0]?.valor);
    return Number.isFinite(rate) && rate > 0 ? rate : 1450;
  } catch {
    return 1450;
  }
}

function buildOrderBy(rate) {
  return {
    published_desc: 'id DESC',
    published_asc: 'id ASC',
    price_asc: `COALESCE(precio_ars, precio * ${rate}) ASC NULLS LAST, id DESC`,
    price_desc: `COALESCE(precio_ars, precio * ${rate}) DESC NULLS LAST, id DESC`,
    year_asc: 'anio ASC NULLS LAST, id DESC',
    year_desc: 'anio DESC NULLS LAST, id DESC',
  };
}

export default async function handler(req, res) {
  const sql = getSql();

  // GET: Catálogo público o listado admin
  if (req.method === 'GET') {
    try {
      const {
        query = '',
        estado = 'Todos',
        sortBy = 'price_desc',
        page = '1',
        pageSize = '12',
        minPrice,
        maxPrice,
        photos = '',
      } = req.query;

      const queryPattern = query?.trim() ? `%${query.trim()}%` : null;
      const estadoFilter = !estado || estado === 'Todos' ? null : estado;
      const parsedPage = Math.max(1, Number.parseInt(page, 10) || 1);
      const parsedPageSize = Math.min(100, Math.max(1, Number.parseInt(pageSize, 10) || 12));
      const offset = (parsedPage - 1) * parsedPageSize;
      const minP = minPrice ? Number(minPrice) : null;
      const maxP = maxPrice ? Number(maxPrice) : null;
      const rate = await getUsdRate(sql);
      const orderByMap = buildOrderBy(rate);
      const orderByClause = orderByMap[sortBy] ?? orderByMap.price_desc;

      const isAdmin = photos === 'all';

      // Si es admin o fotos='all', devolvemos todas las fotos.
      // Si es catálogo público, devolvemos la primera foto para el card y el total de fotos.
      const [data, countResult] = await Promise.all([
        isAdmin
          ? sql`
              SELECT
                id, marca, modelo, anio, kilometros, precio, precio_ars,
                descripcion, estado, fotos
              FROM autos
              WHERE (${queryPattern}::text IS NULL
                     OR marca ILIKE ${queryPattern}
                     OR modelo ILIKE ${queryPattern}
                     OR descripcion ILIKE ${queryPattern}
                     OR estado ILIKE ${queryPattern}
                     OR anio::text ILIKE ${queryPattern}
                     OR kilometros::text ILIKE ${queryPattern}
                     OR precio::text ILIKE ${queryPattern}
                     OR precio_ars::text ILIKE ${queryPattern})
                AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
                AND (${minP}::numeric IS NULL OR precio >= ${minP})
                AND (${maxP}::numeric IS NULL OR precio <= ${maxP})
              ORDER BY ${sql.unsafe(orderByClause)}
              LIMIT ${parsedPageSize} OFFSET ${offset}
            `
          : sql`
              SELECT
                id, marca, modelo, anio, kilometros, precio, precio_ars,
                descripcion, estado,
                CASE
                  WHEN fotos IS NOT NULL AND jsonb_typeof(to_jsonb(fotos)) = 'array' AND jsonb_array_length(to_jsonb(fotos)) > 0
                  THEN ARRAY[to_jsonb(fotos)->>0]
                  ELSE ARRAY[]::text[]
                END AS fotos,
                CASE
                  WHEN fotos IS NOT NULL AND jsonb_typeof(to_jsonb(fotos)) = 'array'
                  THEN jsonb_array_length(to_jsonb(fotos))
                  ELSE 0
                END AS fotos_total
              FROM autos
              WHERE (${queryPattern}::text IS NULL OR marca ILIKE ${queryPattern} OR modelo ILIKE ${queryPattern} OR anio::text ILIKE ${queryPattern})
                AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
                AND (${minP}::numeric IS NULL OR precio >= ${minP})
                AND (${maxP}::numeric IS NULL OR precio <= ${maxP})
              ORDER BY ${sql.unsafe(orderByClause)}
              LIMIT ${parsedPageSize} OFFSET ${offset}
            `,
        sql`
          SELECT COUNT(*)::int AS total
          FROM autos
          WHERE (${queryPattern}::text IS NULL OR marca ILIKE ${queryPattern} OR modelo ILIKE ${queryPattern} OR anio::text ILIKE ${queryPattern})
            AND (${estadoFilter}::text IS NULL OR estado = ${estadoFilter})
            AND (${minP}::numeric IS NULL OR precio >= ${minP})
            AND (${maxP}::numeric IS NULL OR precio <= ${maxP})
        `,
      ]);

      if (!isAdmin) {
        // Caché en el Edge de Vercel: 60 seg de vida, 5 minutos de gracia de fondo
        res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
      }

      return res.status(200).json({
        data,
        total: countResult[0]?.total ?? 0,
      });
    } catch (err) {
      console.error('Error en /api/autos GET:', err);
      return res.status(500).json({ error: 'Error interno al obtener vehículos.' });
    }
  }

  // POST: Crear vehículo
  if (req.method === 'POST') {
    try {
      await verifyToken(req);
    } catch {
      return res.status(401).json({ error: 'No autorizado' });
    }

    const { marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado, fotos } = req.body ?? {};

    if (!marca || !modelo || !anio) {
      return res.status(400).json({ error: 'Marca, modelo y año son obligatorios' });
    }

    try {
      const fotosArray = Array.isArray(fotos) ? fotos : [];
      const result = await sql`
        INSERT INTO autos (
          marca, modelo, anio, kilometros, precio, precio_ars, descripcion, estado, fotos
        ) VALUES (
          ${marca.trim()},
          ${modelo.trim()},
          ${Number(anio)},
          ${kilometros ? Number(kilometros) : null},
          ${precio ? Number(precio) : null},
          ${precio_ars ? Number(precio_ars) : null},
          ${(descripcion || '').trim()},
          ${estado || 'Usado'},
          ${fotosArray}
        )
        RETURNING id
      `;

      return res.status(201).json({ ok: true, id: result[0]?.id });
    } catch (err) {
      console.error('Error en /api/autos POST:', err);
      return res.status(500).json({ error: 'Error interno al crear vehículo.' });
    }
  }

  return res.status(405).json({ error: 'Método no permitido' });
}
