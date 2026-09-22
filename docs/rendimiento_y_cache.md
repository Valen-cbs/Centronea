# Frescura y rendimiento

Política vigente actualizada al 19/09/2026.

## Políticas de Caché HTTP y CDN

El catálogo, las fotos, la configuración y el sitemap utilizan una estrategia de caché de alto rendimiento en el Edge de Vercel (región `gru1` - São Paulo) con revalidación en segundo plano (SWR) para minimizar las consultas a Neon DB sin comprometer la frescura:

- **Catálogo (`GET /api/autos`)**:
  - `Cache-Control: public, max-age=60, s-maxage=86400, stale-while-revalidate=86400` (vista por defecto sin filtros: 24 horas en Edge, 24 horas de retención SWR). Consultas filtradas: `s-maxage=3600, stale-while-revalidate=86400`.
  - La respuesta pública incluye las primeras 3 fotos (`fotos[1:3]`) de cada auto para eliminar round-trips secundarios en la mayoría de las interacciones.
  - La vista administrativa (`?photos=all`) exige JWT y responde siempre `no-store`.

- **Detalle de auto (`GET /api/autos/:id`)**:
  - `Cache-Control: public, max-age=60, s-maxage=86400, stale-while-revalidate=86400` (24 horas en Edge).

- **Fotos (`GET /api/autos/:id/fotos`)**:
  - `Cache-Control: public, max-age=3600, s-maxage=604800, stale-while-revalidate=604800` (7 días en Edge para recursos inmutables en R2).
  - Las fotos de un auto se cachean en el CDN, evitando consultas repetidas a la base de datos por cada hover en el catálogo.

- **Configuración pública (`GET /api/config`)**:
  - `Cache-Control: public, max-age=300, s-maxage=3600, stale-while-revalidate=604800` (1 hora en Edge, 7 días de retención SWR).
  - Respaldada en el servidor por `rememberData` para reducir la carga de lectura de cotización y carrusel.
  - Cualquier escritura (`PUT /api/config`) invalida la caché local inmediatamente mediante `invalidateData`.

- **Sitemap (`GET /api/sitemap`)**:
  - `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400` (1 hora en Edge, 24h de stale).

- **OpenGraph Bot Preview (`GET /api/og-preview`)**:
  - `Cache-Control: public, s-maxage=300, stale-while-revalidate=3600` (5 minutos en Edge).

- **Soporte HTTP HEAD**:
  - Todas las rutas GET aceptan consultas HEAD preservando cabeceras de caché sin transferir el cuerpo.

- **Inmutabilidad de Estáticos**:
  - Bundles JS/CSS en `/assets/*`: `public, max-age=31536000, immutable`.
  - Fotos de Cloudflare R2: `public, max-age=31536000, immutable`.
  - Documentos HTML (`/index.html`): `public, max-age=0, must-revalidate`.

## Caché del Cliente (Navegador)

- El cliente mantiene un snapshot en almacenamiento local (`centronea_default_catalog_cache_v3`) con un TTL de 24 horas para la vista por defecto, asegurando renderizado instantáneo (0ms) con revalidación SWR en segundo plano.
- Las mutaciones en el panel de administración invalidan automáticamente el snapshot local.
- Las fotos secundarias se memorizan en una `Map` en memoria (`photosCache`) durante la sesión del usuario.
- El cliente HTTP (`apiClient`) desacopla el token administrativo de las peticiones públicas para no forzar bypass de caché en el Edge durante sesiones activas.
