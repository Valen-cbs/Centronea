import { carIdSchema } from '../shared/carSchemas.ts';
import { getAutoDetail } from './_services/autoService.ts';
import { publicCacheTags } from './_lib/publicCache.ts';
import { publishedPhotoUrl } from './_lib/r2PhotoUrls.ts';
import type { ApiRequest, ApiResponse } from './_lib/apiHandler.ts';

function escapeHtml(str: unknown): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', ['GET']);
    return res.status(405).end('Method Not Allowed');
  }

  const baseUrl = 'https://centronea.com';

  res.setHeader('Cache-Control', 'no-store');
  const result = carIdSchema.safeParse(req.query?.id);
  if (!result.success) {
    return res.redirect(302, baseUrl);
  }

  const id = result.data;
  try {
    const auto = await getAutoDetail(id);

    if (!auto) {
      // Si el auto no existe, redirigir al catálogo
      return res.redirect(302, baseUrl);
    }

    const title = `${auto.marca} ${auto.modelo} (${auto.anio}) | Centronea Automotores`;
    
    // Formateo de precio
    let priceText = '';
    if (auto.precio) {
      priceText = `$${Number(auto.precio).toLocaleString('es-AR')} USD`;
    } else if (auto.precio_ars) {
      priceText = `$${Number(auto.precio_ars).toLocaleString('es-AR')} ARS`;
    }

    const kmText = auto.kilometros !== null && auto.kilometros !== undefined
      ? `${Number(auto.kilometros).toLocaleString('es-AR')} km`
      : (auto.estado === 'Nuevo' ? '0 km (Nuevo)' : '');

    const details = [priceText, kmText, auto.estado || 'Usado Seleccionado'].filter(Boolean).join(' • ');
    const description = `${details}. Concesionaria Centronea en Resistencia, Chaco. Encontrá tu próximo vehículo con financiación y toma de usados.`;

    const imageUrl = (auto.fotos && auto.fotos.length > 0)
      ? publishedPhotoUrl(auto.fotos[0])
      : `${baseUrl}/og-image.webp`;

    const pageUrl = `${baseUrl}/auto/${id}`;

    const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <link rel="canonical" href="${pageUrl}" />

  <!-- Open Graph / WhatsApp / Facebook -->
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Centronea Automotores" />
  <meta property="og:url" content="${pageUrl}" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:image" content="${escapeHtml(imageUrl)}" />
  <meta property="og:image:secure_url" content="${escapeHtml(imageUrl)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:locale" content="es_AR" />

  <!-- Twitter Cards -->
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(imageUrl)}" />

  <!-- Redirección inmediata si un usuario abre esta URL en navegador -->
  <script>
    window.location.replace("${pageUrl}");
  </script>
</head>
<body style="font-family: sans-serif; padding: 2rem; text-align: center;">
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(description)}</p>
  <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(title)}" style="max-width: 100%; height: auto; border-radius: 8px;" />
  <p><a href="${pageUrl}">Ver ficha completa en Centronea</a></p>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Vercel-Cache-Tag', publicCacheTags.vehicle(id));
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
    return res.status(200).send(html);
  } catch (err) {
    console.error('Error generating og-preview:', err);
    return res.redirect(302, `${baseUrl}/auto/${id}`);
  }
}
