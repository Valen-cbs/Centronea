import { getSql } from '../_lib/db.js';
import { getCatalog } from '../_services/autoService.js';
import { getPublicConfig } from '../_services/configService.js';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', ['GET', 'POST']);
    return res.status(405).json({ error: 'Método no permitido' });
  }

  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = req.headers?.authorization;
    const querySecret = req.query?.secret;
    const isAuthorized = authHeader === `Bearer ${cronSecret}` || querySecret === cronSecret;
    if (!isAuthorized) {
      return res.status(401).json({ error: 'No autorizado para ejecutar warmup' });
    }
  }

  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  try {
    const start = performance.now();
    const sql = getSql();
    const rows = await sql`
      SELECT count(*)::int AS count FROM autos WHERE estado IS NULL OR estado != 'Vendido'
    `;
    const neonDurationMs = Math.round(performance.now() - start);

    // Precalentar la caché de memoria del contenedor y dependencias
    await Promise.allSettled([
      getCatalog({ pageSize: 12, page: 1, sortBy: 'price_desc' }, false),
      getPublicConfig(),
    ]);

    return res.status(200).json({
      ok: true,
      timestamp: new Date().toISOString(),
      neonDurationMs,
      activeCars: rows[0]?.count ?? 0,
      status: 'warm',
    });
  } catch (error) {
    console.error('[Warmup Error]', error);
    return res.status(500).json({
      ok: false,
      error: error.message || 'Error al calentar la base de datos',
    });
  }
}
