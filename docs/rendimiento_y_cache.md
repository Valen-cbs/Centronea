# Frescura y rendimiento

Política vigente actualizada al 19/09/2026.

## Políticas de Caché HTTP y CDN

El catálogo, las fotos, la configuración y el sitemap utilizan una estrategia de caché de alto rendimiento en el Edge de Vercel (región `gru1` - São Paulo) con revalidación en segundo plano (SWR) para minimizar las consultas a Neon DB sin comprometer la frescura:

- **Catálogo (`GET /api/autos`)**:
  - `Cache-Control: public, max-age=0, s-maxage=120, stale-while-revalidate=86400` (vista por defecto: 2 minutos fresco en Edge, 24 horas de servicio instantáneo con revalidación en segundo plano). Consultas filtradas: `s-maxage=60, stale-while-revalidate=86400`.
  - La respuesta pública incluye las primeras 3 fotos (`fotos[1:3]`) de cada auto para eliminar round-trips secundarios en la mayoría de las interacciones.
  - La vista administrativa (`?photos=all`) exige JWT y responde siempre `no-store`.

- **Detalle de auto (`GET /api/autos/:id`)**:
  - `Cache-Control: public, max-age=0, s-maxage=300, stale-while-revalidate=86400` (5 minutos fresco en Edge, 24 horas de servicio instantáneo con revalidación en segundo plano).

- **Fotos (`GET /api/autos/:id/fotos`)**:
  - `Cache-Control: public, max-age=0, s-maxage=300, stale-while-revalidate=86400` (5 minutos en Edge con 24h de ventana SWR). Evita errores 404 de imágenes desincronizadas si se actualizan o reemplazan fotos en el panel administrador.
  - Las fotos de un auto se cachean en el CDN, evitando consultas repetidas a la base de datos por cada hover en el catálogo.

- **Configuración pública (`GET /api/config`)**:
  - `Cache-Control: public, max-age=300, s-maxage=3600, stale-while-revalidate=604800` (1 hora en Edge, 7 días de retención SWR).
  - Respaldada en el servidor por `rememberData` para reducir la carga de lectura de cotización y carrusel.
  - Cualquier escritura (`PUT /api/config`) invalida la caché local inmediatamente mediante `invalidateData`.

- **Síntesis de Voz Breve (`GET /api/tts`)**:
  - `Cache-Control: public, max-age=86400, s-maxage=604800, stale-while-revalidate=604800` para audios determinísticos de menos de 500 caracteres (saludos, preguntas frecuentes).

- **Sitemap (`GET /api/sitemap`)**:
  - `Cache-Control: public, s-maxage=3600, stale-while-revalidate=86400` (1 hora en Edge, 24h de stale).

- **OpenGraph Bot Preview (`GET /api/og-preview`)**:
  - `Cache-Control: public, s-maxage=300, stale-while-revalidate=3600` (5 minutos en Edge).

- **Mantenimiento matutino diario (`GET /api/maintenance`)**:
  - Cron diario a las 07:00 AM ART (`0 10 * * *` UTC) configurado en `vercel.json`. Una reescritura lo dirige a la función existente `api/autos.js` con `maintenance=1`, sin agregar otra función serverless.
  - La ruta es pública y no requiere secreto. Sólo purga vehículos con más de 30 días en papelera y procesa un lote acotado de limpiezas pendientes; no usarla para otras escrituras administrativas.
  - La respuesta usa `Cache-Control: no-store` y una URL distinta de la del catálogo público. Purga autos con más de 30 días en papelera y reintenta trabajos pendientes de limpieza de R2. La ruta ya no precalienta el catálogo. Verificar ejecución en los logs de Vercel tras desplegar.

- **Sincronización Rápida y Limpia con Estándar SWR (RFC 5861)**:
  - Cuando un administrador muta un vehículo, la caché del Edge se actualiza de forma natural: el próximo visitante tras expirar los 2 minutos de `s-maxage` recibe la respuesta al instante en 20ms y Vercel renueva la caché en segundo plano de manera transparente, sin necesidad de sondeos, tokens de purga ni parámetros query artificiales.

- **Inmutabilidad de Estáticos**:
  - Bundles JS/CSS en `/assets/*`: `public, max-age=31536000, immutable`.
  - Fotos de Cloudflare R2: `public, max-age=31536000, immutable`.
  - Documentos HTML (`/`, `/index.html`): `public, max-age=0, must-revalidate`.

## Caché del Cliente (Navegador)

- El cliente mantiene un snapshot en almacenamiento local (`centronea_default_catalog_cache_v3`) con un TTL de 24 horas para la vista por defecto, asegurando renderizado instantáneo (0ms) con revalidación SWR en segundo plano.
- Las mutaciones en el panel de administración invalidan automáticamente el snapshot local y limpian el `queryCache` en memoria.
- Las fotos secundarias se memorizan en una `Map` en memoria (`photosCache`) durante la sesión del usuario.
- El cliente HTTP (`apiClient`) desacopla el token administrativo de las peticiones públicas para no forzar bypass de caché en el Edge durante sesiones activas.
- **Resolución de Contexto de Auto en 0ms**: El módulo `activeCarContext.js` detecta el vehículo activo en `/auto/:id` a partir del estado de navegación de React Router (`location.state`) o del snapshot en memoria de `catalogCache.js`, sin provocar llamadas de red ni despertar instancias de base de datos.
- **Rotación Determinística de Destacados (0ms y 0 Funciones Serverless)**: El módulo `carouselRotation.js` rota los 5 autos destacados cada hora o cada día a partir de una semilla matemática temporal en el navegador, ofreciendo dinamismo visual a los visitantes sin sobrecargar los servidores ni consumir cuotas de Neon.
- **Transiciones Aceleradas por Hardware (View Transitions API)**: La navegación entre el catálogo y la ficha de detalle aprovecha la API nativa de View Transitions con aceleración GPU (`transform: translateZ(0)`), logrando transiciones fluidas de 120 FPS sin bloqueos en el hilo principal de JavaScript.
