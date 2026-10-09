# Arquitectura y contratos actuales

Actualizado el 09/10/2026. Esta es la referencia técnica vigente.

## Responsabilidades

```text
React: vistas → hooks de estado → servicios de aplicación → cliente HTTP
API: endpoints → validación/autenticación → servicios → repositorios y adaptadores
Reglas compartidas: shared/carSchemas.js y shared/speechCleaner.js
```

- `shared/carSchemas.js`: reglas de vehículo, estados admitidos, precios, año, kilometraje y fotos. El formulario y la API usan la misma política (Information Expert).
- `src/lib/carNormalizer.js`: transforma lecturas para presentación. `carForm.js` valida escrituras; su dependencia Zod se carga con la administración.
- `src/lib/activeCarContext.js`: resolución síncrona en 0ms y memoria del contexto del vehículo visualizado en `/auto/:id` para CentroAI (SRP).
- `src/lib/chatMarkdownCleaner.js`: transformador defensivo que convierte tablas Markdown en viñetas mobile-first para evitar desbordes visuales en pantallas estrechas.
- `src/lib/chatContextExtractor.js`: extractor y sintetizador ultraconciso (90–130 caracteres) de intenciones conversacionales (permuta, financiación, visita) para derivación a WhatsApp con Miguel Cabás.
- `src/lib/carouselRotation.js`: rotación pseudoaleatoria determinística de los autos destacados del carrusel en el cliente, basada en semillas temporales sin funciones serverless adicionales.
- `autoService`: coordina persistencia y limpieza de fotos (Controller). El repositorio de autos sólo ejecuta SQL (SRP).
- `storageService` (con pool singleton de conexión a Cloudflare R2), `speechService` y los proveedores de IA aíslan las APIs externas. Los tests sustituyen esos límites para reproducir fallos (Protected Variations).
- `readTextStream`: decodifica UTF-8 y cancela/libera lectores para chat y Live. `LiveAudioCapture` posee el hardware y descarta permisos concedidos después de cerrar la sesión.
- Los hooks conservan los estados y eventos de la interfaz mediante hooks explícitos y desacoplados: `useVehiclesQuery` para consultas públicas/admin con AbortController, `useAutosCatalog` para filtros y paginación de catálogo, `useChatAgent` para ciclo de vida y streaming a 120 FPS, y `useAutosMutations` para mutaciones de inventario.

Estos límites aplican GRASP y SOLID a responsabilidades concretas; no se agregaron interfaces o clases vacías ni una librería global de estado.

## API

| Ruta | Contrato |
| --- | --- |
| `GET /api/autos` | Catálogo público, portada y cantidad de fotos; búsqueda inteligente multi-token; excluye papelera y vendidos (`deleted_at IS NULL AND sold_at IS NULL`), también el valor legado `estado = 'Vendido'`; `{data,total}`. |
| `GET /api/autos?photos=all` | JWT requerido; búsqueda administrativa y fotos completas. |
| `GET /api/autos?trash=only` | JWT requerido; listado de vehículos en papelera de reciclaje (`deleted_at IS NOT NULL`). |
| `GET /api/autos?sold=only` | JWT requerido y `no-store`; vendidos fuera de papelera (`deleted_at IS NULL AND sold_at IS NOT NULL`). No se admite combinar ambos archivos. |
| `POST /api/autos` | JWT, vehículo validado; 201 con `{ok,id}`. Si incluye `?action=empty-trash` vacía la papelera; si incluye `?action=purge-expired` depura vehículos > 30 días. |
| `POST /api/autos/:id?action=restore` | JWT; limpia `deleted_at`, conserva `sold_at` y devuelve el auto a publicados o vendidos según corresponda. |
| `POST /api/autos/:id?action=sell` | JWT; marca vendido con `COALESCE(sold_at, NOW())`, sin cambiar condición ni fotos. Idempotente; 409 si está en papelera. |
| `POST /api/autos/:id?action=unsell` | JWT; limpia `sold_at` y vuelve a publicar. Idempotente; 409 si está en papelera. |
| `POST /api/autos/:id?action=permanent-delete` | JWT; borrado físico únicamente si está en papelera, con limpieza durable de fotos mediante el trigger. |
| `GET /api/autos/:id` | Detalle público (`s-maxage=60, stale-while-revalidate=86400`); 404 si está vendido o en papelera. Con JWT válido permite consultar archivados y responde `no-store`. |
| `GET /api/autos/:id/fotos` | Galería pública (`s-maxage=300, stale-while-revalidate=86400`); 404 para archivados. Con JWT permite fotos de archivados y responde `no-store`. |
| `PUT /api/autos/:id` | Reemplazo completo validado y JWT; 404 si no existe. |
| `DELETE /api/autos/:id` | JWT; 404 si no existe. Actualiza `deleted_at` para enviar publicados o vendidos a papelera. Repetir la solicitud conserva la fecha de eliminación y nunca borra físicamente. |
| `GET /api/sitemap` | Generación dinámica de sitemap XML con publicaciones activas y URLs canónicas indexables. |
| `GET /api/og-preview?id=:id` | Metadatos dinámicos OpenGraph (HTML con tags para WhatsApp y redes) y caché CDN. |
| `GET /api/config` | Sólo cotización y configuración del carrusel. Las selecciones se resuelven desde vehículos actuales. |
| `GET /api/config?scope=admin` | JWT; configuración completa, incluida la guía del agente. |
| `PUT /api/config` | JWT; sólo cotización, carrusel o guía, con validación específica. |
| `POST /api/login` | Credenciales, comparación timing-safe y rate limit; JWT HS256 de 12 horas. |
| `POST /api/upload` | JWT, JPEG/PNG/WebP, firma binaria y hasta 3 MiB decodificados. |
| `DELETE /api/upload` | JWT; sólo URLs de R2 propio bajo `autos/` sin referencias actuales en vehículos. |
| `POST /api/chat` | Roles user/assistant, último mensaje user; streaming, cancelación, timeout y parámetro opcional `currentCarId` para inyectar `<user_current_context>` con el auto activo en pantalla. |
| `POST /api/transcribe` | Base64 válido, MIME de audio permitido, límite de 3 MiB y rate limit. El prompt se decide en el servidor. |
| `GET/POST /api/tts` | Texto de 1 a 5000 caracteres, voz y velocidad validadas, rate limit y liberación del websocket. |
| `POST /api/parse-car` | JWT y rate limit; salida de IA validada antes de entregar la ficha. |

Métodos no admitidos: 405 con `Allow`. Validación: 400. Autenticación: 401. Rate limit: 429 con `Retry-After` en segundos. Las excepciones inesperadas devuelven un mensaje genérico y se registran en el servidor.

## Precios y SQL

La tasa se consulta en Neon. Se ignora cualquier `rate` enviado por el cliente. Para filtros ARS se prioriza el precio explícito ARS; para USD, el explícito USD. Sólo se convierte cuando falta el precio de la moneda solicitada, sin redondear umbrales. El orden por precio usa el equivalente ARS.

Una única relación SQL filtrada alimenta el resultado y el recuento. La búsqueda admin incluye descripción, estado, kilometraje y precios también cuando la página pedida queda fuera de rango. Sólo los nombres de orden y proyecciones constantes usan `sql.unsafe`; los valores del cliente son parámetros SQL.

## Escrituras y fotos

El panel separa Publicados, Vendidos y Papelera. `sold_at` registra cuándo se marcó la venta; `estado` conserva la condición del vehículo y ya no admite `Vendido` en escrituras ordinarias. Vendidos conserva ficha y fotos sin vencimiento. Al enviarlo a papelera se conserva la fecha de venta: restaurarlo lo devuelve a vendidos; volver a publicar requiere `unsell`.

La migración incremental `007_car_sold_at.sql` agrega una columna nullable sin clasificar eliminaciones históricas como ventas. Aplicarla antes de publicar el código que consulta `sold_at`. No agrega funciones serverless ni crons. Las mutaciones invalidan las cachés locales y publican `catalog_version`; las visitas públicas conservan SWR y URLs limpias. El carrusel revalida su catálogo secundario al cambiar la versión y mantiene cuatro ciclos sin reutilizar unidades cuando se reduce el inventario.

La escritura SQL se confirma antes de retirar fotos antiguas. El borrado espera al adaptador R2; si falla después de confirmar la escritura, responde `{ok:true,cleanupPending:true}` y registra el fallo. El panel informa que la limpieza sigue pendiente; no repite la escritura ni intenta deshacer un cambio confirmado.

Los uploads se hacen en grupos de tres. Si alguno falla, se espera el grupo y se limpian las cargas exitosas. Ante un error de red que deje incierta la confirmación de una escritura, el cliente conserva las fotos para evitar borrar un archivo que pudo quedar referenciado.

Las limpiezas diferidas de R2 se registran de forma durable en la tabla outbox `media_cleanup_jobs` en Neon para su procesamiento y reconciliación resiliente. La comprobación de referencias en base de datos reduce el riesgo de borrar fotos compartidas, evitando inconsistencias entre Neon y R2.

## IA y voz

El SDK instalado utiliza `maxOutputTokens`. Chat espera hasta 8 segundos por el primer fragmento de cada candidato y tiene un límite total de 45 segundos. El fallback ocurre antes de empezar la respuesta. La desconexión cancela al proveedor; una interrupción posterior se comunica al cliente.

El inventario y la guía se leen en cada petición. Si no se puede verificar el inventario, se responde 503. Si la petición incluye `currentCarId`, se localiza en memoria el vehículo en cuestión y se inyecta la etiqueta `<user_current_context>` en el System Prompt, instruyendo a CentroAI para responder con precisión inmediata a consultas como "¿Qué auto es este?" o dudas sobre precio y kilometraje.

Para garantizar fluidez a 120 FPS en el cliente, `useChatAgent` agrupa los fragmentos del stream HTTP usando `requestAnimationFrame`, evitando saturar React con re-renders excesivos. Adicionalmente, el frontend procesa las respuestas mediante `cleanChatMarkdown`, convirtiendo tablas Markdown en viñetas limpias para evitar roturas de diseño en pantallas móviles estrechas (320px–420px).

El fallback TTS conserva el texto completo segmentándolo. Su respuesta no se guarda en cachés compartidas, ya que puede incluir contenido de una conversación.

## Papelera de Reciclaje y Ciclo de Retención (Soft-Delete a 30 días)

El sistema de papelera implementa un esquema de dos fases mediante triggers en PostgreSQL (Neon):

1. **Trigger `BEFORE DELETE` (`trg_autos_before_delete`):**
   - Cuando un auto activo (`deleted_at IS NULL`) recibe una sentencia `DELETE FROM autos WHERE id = ...`:
     - El trigger actualiza `deleted_at = NOW()` y `updated_at = NOW()`.
     - Retorna `NULL`, lo que cancela la eliminación física en la tabla `autos`. La fila permanece en la base de datos pero queda aislada en la papelera y excluida de consultas públicas, catálogo, sitemap y agente CentroAI.
   - Si el auto ya se encuentra en la papelera (`deleted_at IS NOT NULL`):
     - El trigger retorna `OLD`, permitiendo la eliminación física definitiva (**hard delete**).

2. **Trigger `AFTER DELETE` (`trg_autos_after_delete_cleanup`):**
   - Se dispara únicamente al concretarse un `DELETE` físico definitivo (vaciado manual de papelera, eliminación individual forzada o purga periódica a 30 días).
   - Inserta automáticamente las URLs de las fotos del auto en `media_cleanup_jobs` para su depuración en Cloudflare R2 sin dejar objetos huérfanos. Durante el período de papelera activa (30 días), las imágenes se preservan intactas en R2 para permitir su restauración completa.

3. **Purga Periódica vs Cuota de Cómputo de Neon:**
   - La purga de autos con más de 30 días (`DELETE FROM autos WHERE deleted_at IS NOT NULL AND deleted_at < NOW() - INTERVAL '30 days'` o la función `purge_expired_trash_autos(30)`) se orquesta de forma programada una vez al día a través del cron matutino de Vercel (`0 10 * * *` = 07:00 AM ART).
   - **Diseño deliberado:** Se evita deliberadamente el uso de extensiones de background worker continuo en base de datos como `pg_cron` en Neon Serverless, ya que impedirían la suspensión de la base de datos agotando en días las 100 horas mensuales del plan gratuito.
