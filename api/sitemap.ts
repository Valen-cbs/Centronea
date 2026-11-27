import { publicCacheTags } from './_lib/publicCache.ts';
import { getSitemapCars } from './_services/autoService.ts';
import type { ApiRequest, ApiResponse } from './_lib/apiHandler.ts';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).end('Method Not Allowed');
  }

  res.setHeader('Cache-Control', 'no-store');
  try {
    const rows = await getSitemapCars();

    const baseUrl = 'https://centronea.com';
    const today = new Date().toISOString().split('T')[0];

    const urls = [
      `  <url>\n    <loc>${baseUrl}/</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>`,
    ];

    for (const car of rows) {
      const carDate = car.updated_at
        ? new Date(car.updated_at).toISOString().split('T')[0]
        : today;
      urls.push(
        `  <url>\n    <loc>${baseUrl}/auto/${car.id}</loc>\n    <lastmod>${carDate}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`
      );
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join(
      '\n'
    )}\n</urlset>`;

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Vercel-Cache-Tag', publicCacheTags.sitemap);
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(xml);
  } catch (err) {
    console.error('Error generating sitemap:', err);
    // Fallback con sitemap básico si falla la DB
    const fallbackXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>https://centronea.com/</loc>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    return res.status(200).send(fallbackXml);
  }
}
