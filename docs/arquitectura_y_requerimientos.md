# Arquitectura Técnica, Requerimientos y Memoria Maestra de Centronea

> **Documento Oficial Único y Fuente de Verdad Técnica de Centronea**
> *Referencia relevada el 18 de noviembre de 2026 en `d4b0e2c`.*
> Este documento consolida la arquitectura completa, contratos de API, especificaciones de base de datos, memoria de pedidos y directivas obligatorias para todos los desarrolladores y agentes de IA.

Los casos de uso, realizaciones, estados y despliegue relevados se consultan en el [índice UML](uml/README.md). El archivo Draw.io conserva la vista histórica. El [plan TypeScript](migracion-typescript.md) contiene el diseño y las pruebas para comparar la migración con la versión actual.

---

## 1. Visión y Realidad Comercial del Negocio

### 1.1. Identidad de la Empresa
- **Razón y Localización**: **Centronea Automotores** es una concesionaria física de vehículos usados seleccionados y 0km ubicada en **Av. Alvear 599, Resistencia, Chaco, Argentina**.
- **Titular y Responsable**: El dueño y director comercial de la concesionaria es **Miguel Cabás** (`miguel.cabas@yahoo.com.ar`).
- **Aclaración Crucial sobre el Nombre**: *"Centronea"* es el **nombre comercial de la empresa**, **NO** un apellido personal. Ninguna persona se apellida "Centrone" ni debe ser referenciada como tal.
- **Canal de Conversión Primario**: El escaparate digital y el asesor virtual tienen como fin último calificar al visitante y derivarlo de forma fluida a una conversación directa por WhatsApp con Miguel Cabás (`+54 9 362 496-6677`) o coordinar una visita presencial a la agencia.

### 1.2. Escala Real vs. La Trampa de la Sobreingeniería ("Enterprise Trap")
Muchos modelos de IA asumen automáticamente patrones de plataformas de comercio electrónico masivas (MercadoLibre o Amazon con cientos de miles de ítems) y proponen arquitecturas innecesarias y perjudiciales. En Centronea aplican las siguientes realidades:
- **Volumen Habitual de Inventario**: El catálogo activo oscila entre **20 y 50 vehículos**, con un techo proyectado que difícilmente superará los **100 autos**.
- **Peso de Datos**: El inventario completo comprimido (gzip) pesa entre **30 y 50 KB**.
- **PROHIBIDO Paginación Pesada de Servidor con Cursores**: Filtrar, ordenar y paginar 40 vehículos en memoria en el cliente o mediante una única consulta SQL simple en PostgreSQL toma **menos de 1 milisegundo**. No agregar capas complejas de cursores ni microservicios de conteo.
- **PROHIBIDO Virtualización de Listas (`react-window`, `tanstack-virtual`)**: Renderizar 30 a 50 tarjetas DOM con `content-visibility: auto` (ya integrado en CSS) corre a **120 FPS fluidos** en cualquier teléfono inteligente. Las librerías de virtualización desincronizan el scroll, rompen gestos táctiles en iOS y añaden deuda técnica sin beneficio medible.
- **PROHIBIDO Micro-Optimización de Índices Complejos y Trigramas**: En tablas de menos de 100 filas, un escaneo secuencial en PostgreSQL toma **0.05 ms**. No crear árboles B-Tree redundantes o extensiones pesadas de trigramas.
- **PROHIBIDO RAG con Bases Vectoriales (Pinecone, Chroma, Embeddings)**: El catálogo activo completo entra cómodamente en el prompt de contexto de CentroAI (apenas unos pocos miles de tokens). No requiere bases de datos vectoriales.

---

## 2. Restricciones Críticas de Infraestructura y Guardrails Inviolables

### 2.1. Límite de 12 Funciones Serverless en Vercel Hobby
- **Límite Estricto**: El plan Vercel Hobby permite un máximo de **12 Serverless Functions** (entradas en `api/`).
- **Estado Actual**: El proyecto cuenta con **11 funciones activas** consolidadas en `api/`:
  1. `api/autos.ts`: Catálogo público, búsqueda multi-token, paginación y cron de mantenimiento.
  2. `api/autos/[id].ts`: Detalle de vehículo, galería y mutaciones de estado (`sell`, `unsell`, `restore`, `permanent-delete`).
  3. `api/chat.ts`: Orquestación de streaming para CentroAI (chat web).
  4. `api/config.ts`: Cotización USD/ARS, carrusel y directivas comerciales del agente.
  5. `api/login.ts`: Autenticación administrativa segura con JWT HS256.
  6. `api/og-preview.ts`: Metadatos dinámicos OpenGraph para WhatsApp y redes sociales.
  7. `api/parse-car.ts`: Extracción asistida de fichas técnicas con IA para administración.
  8. `api/sitemap.ts`: Generación dinámica de sitemap XML canónico.
  9. `api/transcribe.ts`: Transcripción de audio a texto para búsqueda por voz y dictado.
  10. `api/tts.ts`: Síntesis de voz neural argentina con streaming y fallback.
  11. `api/upload.ts`: Carga, validación binaria y eliminación de imágenes en Cloudflare R2.
- **Regla Inviolable**: **PROHIBIDO** crear entradas nuevas en `api/` para micro-rutas (ej: `api/autos/count.js`, `api/cron/warmup.js`). Toda nueva funcionalidad debe consolidarse mediante parámetros de acción en las rutas existentes (ej: `POST /api/autos?action=empty-trash`).
- **Protección Automatizada**: La suite de pruebas en `tests/architecturalInvariants.test.js` audita el directorio `api/` y falla de inmediato si el conteo supera 12.

### 2.2. Neon Serverless PostgreSQL: Cuota y Prevención de Cold Starts
- **Cold Start**: Tras 5 minutos de inactividad, la instancia de cómputo serverless de Neon se suspende. Despertarla demora entre **2 y 3 segundos**.
- **Cuota Mensual**: El plan gratuito de Neon cuenta con **100 horas mensuales de cómputo activo**.
- **PROHIBIDO Crons de Warmup Continuos**: Tareas cron cada 2, 5 o 10 minutos agotarían las 100 horas en menos de una semana, tumbando la base de datos en producción.
- **PROHIBIDO `pg_cron`**: Activar workers en segundo plano dentro de Neon impide que la base de datos se suspenda, consumiendo cómputo 24/7.
- El cron de `vercel.json` llama a `GET /api/autos?action=maintenance` a las 07:00 ART (10:00 UTC) con `Authorization: Bearer <CRON_SECRET>`. Confirma la purga de papelera de 30 días y programa reintentos de limpieza de medios y OCR con `waitUntil`. [Secuencia de mantenimiento](uml/svg/uc-16-mantenimiento.svg)

### 2.3. Cloudflare R2: Almacenamiento Inmutable a Costo $0 Egress
- **Cabeceras de Almacenamiento**: Las fotos se sirven con `Cache-Control: public, max-age=31536000, immutable`.
- **Cero Costo de Transferencia**: R2 no cobra por ancho de banda saliente (egress).
- **Configuración Dinámica**: Todas las credenciales (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`) provienen de variables de entorno de Vercel. Prohibido hardcodear nombres de bucket en el código.
- **Carga en Lotes**: Las fotos se cargan en lotes concurrentes de 3 imágenes con compresión previa en el navegador.
- **Limpieza Confiable Outbox**: La depuración de imágenes huérfanas se respalda de forma durable en la tabla `media_cleanup_jobs` en Neon con triggers PostgreSQL.

---

## 3. Reglas Permanentes de UI y Experiencia de Usuario (Inviolables)

### Regla 1: PROHIBIDO Placeholders con Ejemplos en Vehículos
- **NUNCA** agregar atributos `placeholder` con ejemplos aclaratorios (como `"Ej: Toyota"`, `"Ej: Corolla"`, `"Ej: 2022"`, `"Ej: 21000"`, `"0 si es nuevo"`, etc.) en formularios de vehículos (`CarFieldsGrid`, `AutoForm`, `AdminAICreator`, tasación, etc.).
- Los campos de entrada deben ser visualmente limpios, sobrios y sin textos sugeridos por defecto.
- Auditado automáticamente por `tests/architecturalInvariants.test.js`.

### Regla 2: Control Estricto de Alcance y Protección del Footer/Mapa
- Modificar única y exclusivamente los componentes solicitados por el usuario.
- **NUNCA** modificar el Footer (`src/components/Footer.tsx`) ni alterar el iframe de Google Maps (`EMBED_MAP_URL`), coordenadas o estilos visuales.

### Regla 3: CERO Auto-Scroll Vertical Involuntario (`scrollIntoView` PROHIBIDO)
- **NUNCA** invocar `element.scrollIntoView()` en miniaturas, pestañas o carruseles.
- `scrollIntoView()` altera involuntariamente el viewport vertical general del usuario (`window.scrollY`), provocando saltos bruscos en pantalla.
- **Patrón Obligatorio**: Todo contenedor deslizable debe mover única y exclusivamente su propio eje horizontal interno:
  ```javascript
  container.scrollTo({
    left: targetLeft,
    behavior: 'smooth',
  });
  ```
- Auditado estrictamente por `tests/architecturalInvariants.test.js` en todo `src/`.

### Regla 4: Diseño FULL RESPONSIVE Mobile-First (320px a 4K)
- Más del **80% de los usuarios** acceden desde dispositivos móviles (pantallas de 320px a 420px de ancho).
- **PROHIBIDO recortar controles**: Nunca usar `overflow-hidden` rígidos sobre botones, numeración de páginas o barras de herramientas.
- Usar tokens adaptativos: `h-8.5 sm:h-10`, `px-2.5 xs:px-3 sm:px-4`, `text-xs sm:text-sm`, `min-w-[34px] sm:min-w-[40px]`.
- Utilizar `shrink-0` conscientemente para evitar compresión indeseada en flexbox.
- Soportar unidades dinámicas `100dvh` y zonas seguras `env(safe-area-inset-top)` y `env(safe-area-inset-bottom)`.
- Objetivos táctiles con altura mínima ≥ 38px y clase CSS `touch-manipulation`.

### Regla 5: Arquitectura Intocable del Carrusel Hero (4 Ciclos y Exclusión Mutua)
- 4 ciclos estrictos (Ciclo 0, 1, 2, 3) con hasta 5 autos cada uno.
- **Exclusión Mutua Absoluta**: **UN AUTO NO PUEDE REPETIRSE ENTRE CICLOS**. Si un auto está en el Ciclo 0, no puede aparecer en el 1, 2 o 3. Al autocompletar cupos por precio descendente, se seleccionan exclusivamente autos no utilizados (`usedCarIds`).
- **Preferencia Horaria del Ciclo 0**: El Ciclo 0 (selección destacada de Miguel) rota exclusivamente en **Mañana (06-12), Tarde (12-18) y Noche (18-24)**; **NUNCA se muestra en la Madrugada (00-06)**. La madrugada está reservada para los ciclos automáticos / secundarios.

### Regla 6: Identidad Visual Sofisticada y Sistema de Toasts
- Identidad estética sobria inspirada en Apple VisionOS / Linear / Vercel (tonos zinc, slate, acentos ámbar dorados sutiles).
- **PROHIBIDO**: Cajas gigantes verde esmeralda brillante (`bg-emerald-50`) o bordes chillones.
- **Sistema de Notificaciones**: Utilizar `ToastContext` (`useToast()`). Ubicado en la esquina **superior derecha en escritorio** (`top-5 right-5`) y **centrado superior en móviles**. Prohibido ubicar toasts abajo a la derecha (`bottom-5`).

---

## 4. Arquitectura de Caché y Rendimiento (Tridente 0–20 ms)

Centronea opera a velocidades de **0 a 20 ms** mediante un tridente sincronizado de tres capas:

```mermaid
flowchart TD
    User([Visitante]) --> L1{Caché L1: Navegador}
    L1 -- Hit: 0 ms --> RenderInstant[Renderizado Instantáneo en Cliente]
    L1 -- Miss / Background SWR --> L2{Caché L2: Vercel Edge CDN gru1}
    L2 -- Hit: ~20 ms --> EdgeResponse[Entrega Perimetral São Paulo]
    L2 -- Miss / Revalidación --> DB[(Neon Serverless DB)]
    DB -- Consulta: 20-40 ms / Cold: 2s --> L2
    User --> L3[Caché L3: Cloudflare R2 Fotos]
    L3 -- Inmutable: max-age=1 año --> FotosDelivery[Entrega Perimetral R2 $0 Egress]
```

### 4.1. Nivel 1 — Navegador / Cliente (`src/lib/catalogCache.ts`)
- Almacena un snapshot del catálogo predeterminado en `localStorage` / `sessionStorage` (`centronea_default_catalog_cache_v3`, retención de 24 horas).
- Al recargar la web o volver a ella, la interfaz se renderiza en **0 ms** sin pantallas en blanco ni spinners lentos, mientras valida en segundo plano mediante SWR.
- Incluye caché en memoria para fichas individuales (`centronea_auto_detail_${id}`).
- El evento de ventana `centronea:catalog-version-changed` y los cambios de storage propagan las revisiones. El servicio descarta entradas afectadas cuando observa una revisión nueva.
- Las mutaciones confirmadas de inventario invalidan cachés locales mediante `carService.ts`. La cotización invalida las consultas correspondientes y conserva galerías. [Secuencia del catálogo](uml/svg/uc-01-catalogo.svg) · [Secuencia de configuración](uml/svg/uc-09-configuracion.svg)

### 4.2. Nivel 2 — Edge CDN con SWR (`vercel.json` y `api/autos.ts`)
- Nodo de Edge en San Pablo, Brasil (`gru1`), con latencia mínima hacia Argentina.
- Políticas de cabecera RFC 9111:
  - **Catálogo por defecto (`GET /api/autos`)**: `public, max-age=0, s-maxage=120, stale-while-revalidate=86400`. Entrega en ~20 ms y revalida de forma asíncrona contra la base de datos tras 2 minutos.
  - **Catálogo filtrado**: `s-maxage=60, stale-while-revalidate=86400`.
  - **Detalle de auto (`GET /api/autos/:id`)**: `public, max-age=0, s-maxage=60, stale-while-revalidate=86400` (público) o `no-store` (admin).
  - **Galería de fotos (`GET /api/autos/:id/fotos`)**: `public, max-age=0, s-maxage=300, stale-while-revalidate=86400`. TTL balanceado que previene imágenes rotas 404 al editar fotos.
  - **Configuración pública (`GET /api/config`)**: `public, max-age=0, s-maxage=60, stale-while-revalidate=86400`.
  - **Sitemap (`GET /api/sitemap`)**: `public, s-maxage=3600, stale-while-revalidate=86400`.
  - **Previsualización OpenGraph (`GET /api/og-preview`)**: `public, s-maxage=300, stale-while-revalidate=3600`.
- **PROHIBIDO Cache-Busting con Query Params (`?v=`, `?t=`, timestamps)**:
  - Vercel Edge Cache indexa por la URL completa. Inyectar `?v=` destruye el Cache Hit Ratio, derivando cada petición al backend y despertando Neon en frío (**demora de 2 a 3 segundos innecesaria**). Las URLs públicas deben permanecer siempre limpias.

### 4.3. Nivel 3 — Almacenamiento Inmutable (`Cloudflare R2`)
- Fotos servidas con `Cache-Control: public, max-age=31536000, immutable`. Cero costo de transferencia saliente.
- La cabecera permite caché en el navegador. La caché compartida de Cloudflare requiere activar un dominio propio para el bucket.
- Los primeros 3 elementos de fotos (`fotos[1:3]`) se devuelven en la consulta pública del catálogo, eliminando viajes de red secundarios para las portadas.

### 4.4. Deduplicación en Vuelo y Desacoplamiento de Tokens (`src/lib/apiClient.ts`)
- Deduplica llamadas GET idénticas concurrentes en el frontend compartiendo la misma promesa en memoria (`inFlightRequests`).
- Desacopla el token de autenticación administrativa de las consultas públicas: no inyecta `Authorization` en llamadas públicas ordinarias para no provocar bypass involuntario de la caché perimetral en el CDN.

### 4.5. Puerto de caché de lecturas en el navegador

`ReadCache<Value>` define lectura síncrona (`peek`), escritura con TTL (`set`), carga bajo demanda (`read`), borrado exacto e invalidación por prefijo. `createMemoryReadCache` implementa cache-aside. Comparte cargas concurrentes, mide la vigencia desde la respuesta y vuelve a leer si hubo una invalidación durante la carga. `peek` admite `allowStale` para obtener la última respuesta aceptada durante la ventana de retención que configure el adaptador. Si falla una revalidación, `read` propaga el error y el valor previo puede seguir visible. [Clases y dependencias](uml/svg/clases-cache-lecturas.svg)

El catálogo público y la galería usan el adaptador para valores en RAM. El catálogo persistido de 24 horas, la deduplicación HTTP, el CDN y R2 conservan sus políticas. El servidor tiene su propia caché por instancia y la copia de imágenes para recorte tiene un presupuesto por bytes. Un reemplazo que requiera I/O asíncrona puede funcionar como fuente detrás de `read`; `peek` debe seguir disponible de forma síncrona para el primer render.

`adminDataCache` compone el adaptador con copias defensivas y una identidad de sesión. El inventario y la cola reciben `AdminReadCache` y funciones de carga por inyección. El panel suministra un `InventoryOverviewReader` que calcula sus totales desde el inventario compartido y permite recurrir a la consulta de resumen con conjuntos incompletos. Las respuestas privadas viven en RAM. Las mutaciones confirmadas y los avisos entre pestañas invalidan las lecturas afectadas. El cambio de sesión descarta la memoria privada y rechaza lecturas en vuelo de la sesión anterior.

En «Asignar propietarios», `ownerAssignmentQueries` proyecta la cola y sus portadas desde la misma instantánea de Inicio y Publicados. La vigencia es de cinco minutos y la última lectura puede permanecer en RAM hasta el fin de la sesión de doce horas. Si hay datos retenidos, el diálogo los muestra mientras espera la actualización compartida. Si faltan filas o el campo `propietario`, usa la consulta privada de pendientes (TTL de 60 segundos). Ordena por sección, precio efectivo en ARS descendente e ID ascendente para desempatar. «Reintentar» y «Actualizar pendientes» fuerzan la consulta de pendientes. PostgreSQL sólo confirma si `propietario IS NULL`. [Secuencia UC-07](uml/svg/uc-07-propietario.svg)

---

## 5. Contratos de la API Serverless

| Ruta | Método | Autenticación | Cache-Control | Descripción y Comportamiento |
| :--- | :---: | :---: | :--- | :--- |
| `/api/autos` | GET | JWT para inventario privado | `s-maxage=120` (canónico) / `s-maxage=60` (filtros no predeterminados) / `no-store` (admin) | Retorna `{data,total,exchangeRate,version}`. La respuesta canónica agrega `catalogData` con hasta 100 filas públicas y conserva la primera página en `data`. Excluye papelera, vendidos por fecha y estado histórico Vendido. Admin usa `inventory=all&photos=all` para la lectura completa. |
| `/api/autos?action=unassigned` | GET | Requerida (JWT) | `private, no-store` | Devuelve `{data}` con vehículos pendientes de propietario. |
| `/api/autos?action=maintenance` | GET | Bearer `CRON_SECRET` | `no-store` | Purga programada de papelera y reintentos de limpieza y OCR. |
| `/api/autos` | POST | Requerida (JWT) | `no-store` | Crea un vehículo o ejecuta acciones de mantenimiento: `?action=empty-trash` (vaciar papelera) o `?action=purge-expired` (purgar vehículos > 30 días). Retorna `{ok, id, version}`. |
| `/api/autos/:id` | GET | Opcional | `s-maxage=60` (público) / `no-store` (admin) | Ficha individual. `/api/autos/:id/fotos` reescribe a `fotosOnly=1` y devuelve `{fotos,revision,version}` con `s-maxage=300` para público. Retorna 404 si el auto no existe o está archivado o vendido (salvo con JWT admin). |
| `/api/autos/:id` | PUT | Requerida (JWT) | `no-store` | Actualización completa del vehículo validada con Zod. Encola automáticamente fotos sustituidas en `media_cleanup_jobs` para R2. |
| `/api/autos/:id` | DELETE | Requerida (JWT) | `no-store` | Envía el vehículo a la papelera (`deleted_at = NOW()`). Idempotente. Retorna `{ok,softDeleted,cleanupPending,version}`. |
| `/api/autos/:id` | POST | Requerida (JWT) | `no-store` | Operaciones administrativas de estado: `?action=sell` (marca vendido con `sold_at`), `?action=unsell` (vuelve a publicar), `?action=restore` (restaura de papelera respetando venta previa), `?action=permanent-delete` (borrado físico definitivo con trigger R2). |
| `/api/autos/:id` | POST | Requerida (JWT) | `no-store` | `action=update-photo` reemplaza por índice y URL original, preservando historial. `action=assign-owner` asigna sólo si aún está pendiente. Ambas acciones devuelven 409 por conflicto y 404 si desapareció el vehículo. |
| `/api/config` | GET | JWT para `scope=admin` | `s-maxage=60` (público) / `no-store` (admin) | La proyección pública incluye cotización, carrusel, WhatsApp y revisión. Admin incorpora guía privada y despacha `view=overview`, `analytics` y `analytics-day`. |
| `/api/config` | PUT | Requerida (JWT) | `no-store` | Actualización de cotización, carrusel o guía comercial. Invalida inmediatamente la caché local en memoria. |
| `/api/login` | POST | Pública | `no-store` | Comparación de credenciales en tiempo constante (`timingSafeEqual`) resistente a ataques de temporización. Rate limited (5 req/min). Retorna JWT HS256 con validez de 12 horas. |
| `/api/chat` | POST | Pública | `no-store, no-transform` | Streaming HTTP de CentroAI. Recibe `messages`, `sessionId` y `currentCarId`. Inyecta `<user_current_context>` en el System Prompt. Registra auditoría asíncrona en `chat_logs`. |
| `/api/transcribe` | POST | JWT para `context: admin` o `?preview=1` | `no-store` | Recibe audio base64 (hasta 3 MiB). El texto final usa la política de modelos con límite de 15 solicitudes por minuto. La vista previa privada admite 768 KiB, usa el primer modelo disponible y tiene un límite independiente de 12 solicitudes por minuto. |
| `/api/tts` | GET / POST | Pública | `private, no-store` salvo frases genéricas exactas por GET | Streaming MPEG con Edge TTS y fallback a Google. La lista de frases compartibles vive en el handler. |
| `/api/parse-car` | POST | Requerida (JWT) | `no-store` | Extracción inteligente de ficha vehicular por IA (Gemini / Groq) a partir de texto libre o dictado por voz. |
| `/api/upload` | POST | Requerida (JWT) | `no-store` | Carga de imágenes a Cloudflare R2 con validación binaria de magic bytes (JPEG, PNG, WebP) y claves únicas. Admite imagen y miniatura en el mismo envío. |
| `/api/upload` | GET | Requerida (JWT) | `private, no-store` | Lectura de una imagen de origen para el editor de recorte. Devuelve `{dataUrl}`. |
| `/api/upload` | DELETE | Requerida (JWT) | `no-store` | Eliminación de URLs huérfanas en R2 sin referencias activas en vehículos. |
| `/api/sitemap` | GET | Pública | `s-maxage=3600, stale-while-revalidate=86400` | Generación de XML Sitemap con URLs canónicas de vehículos activos. |
| `/api/og-preview` | GET | Pública | `s-maxage=300, stale-while-revalidate=3600` | Metadatos HTML OpenGraph dinámicos para WhatsApp y redes sociales cuando detecta user-agents de bots (`whatsapp`, `facebookexternalhit`, etc.). |

---

## 6. Base de Datos, Triggers y Ciclo de Vida de Vehículos

### 6.1. Esquema de Tablas (Neon PostgreSQL)
El [esquema de referencia](esquema-verificado.sql) llega a la migración 007. Las [migraciones SQL](../migrations/) agregan validación de kilometraje, revisión atómica, origen de financiación, propietario privado e historial privado de fotos.
- **`autos`**: `id uuid PRIMARY KEY`, `marca text`, `modelo text`, `color text`, `combustible text`, `transmision text`, `ubicacion text DEFAULT 'Resistencia, Chaco'`, `anio integer`, `precio numeric`, `precio_ars numeric`, `kilometros bigint`, `descripcion text`, `estado text`, `tipo_vehiculo text DEFAULT 'auto'` (CHECK `auto`, `moto`, `camioneta`, `utilitario`), `fotos text[]`, `financiacion_detalle text`, `fecha_agregacion timestamptz`, `updated_at timestamptz`, `deleted_at timestamptz`, `sold_at timestamptz`.
- **`configuracion`**: `clave text PRIMARY KEY`, `valor text`, `actualizado_en timestamptz`. Claves comerciales: `usd_to_ars_rate`, `centronea_carousel_config`, `agent_business_guide`, `catalog_version`, `whatsapp_phone`.
- **`chat_logs`**: `id serial PRIMARY KEY`, `ip_usuario text`, `session_id text`, `mensaje_usuario text`, `respuesta_ia text`, `modelo_usado text`, `flag_riesgo boolean DEFAULT false`, `metadata jsonb`, `creado_en timestamptz`.
- **`media_cleanup_jobs`**: `id bigserial PRIMARY KEY`, `urls text[]`, `attempts integer DEFAULT 0`, `last_error text`, `created_at timestamptz`, `next_attempt_at timestamptz`, `processed_at timestamptz`.
- **`flyer_analysis_jobs`**: outbox para análisis OCR multimodal en segundo plano.
- **Campos privados de `autos`**: `propietario`, `propietario_entidad` y `fotos_historial`. La proyección pública aplica una lista positiva de campos.

### 6.2. Papelera de Reciclaje y Soft-Delete en Dos Fases
La acción administrativa de papelera actualiza `deleted_at`. El repositorio exige esa misma marca para ejecutar el borrado físico definitivo. Los triggers respaldan ambas fases. [Estados del vehículo](uml/svg/estado-inventario.svg) · [Secuencia de cambios de estado](uml/svg/uc-08-estados.svg)

1. **Trigger `BEFORE DELETE` (`trg_autos_before_delete`)**:
   - Si el auto está activo (`deleted_at IS NULL`), asigna `deleted_at = NOW()` y cancela el `DELETE` físico retornando `NULL`. La fila permanece en la base de datos pero queda excluida del catálogo público, sitemap y CentroAI.
   - Si el auto ya estaba en la papelera (`deleted_at IS NOT NULL`), retorna `OLD`, permitiendo el **hard delete** definitivo.
2. **Trigger `AFTER DELETE` (`trg_autos_after_delete_cleanup`)**:
   - Se dispara únicamente al concretarse un hard delete definitivo (vaciar papelera o purga programada).
   - Encola las URLs de fotos e historial en `media_cleanup_jobs`. Para fotos retiradas del inventario espera al menos 49 horas, considerando la vigencia de la respuesta CDN y el snapshot del navegador. Cuando procesa el trabajo, vuelve a comprobar referencias por URL y alias. Durante la permanencia en papelera, las imágenes siguen disponibles para restaurar.
3. **Purga Automática de 30 Días**:
   - Función SQL `purge_expired_trash_autos(30)`:
     ```sql
     DELETE FROM autos
     WHERE deleted_at IS NOT NULL
       AND deleted_at < NOW() - INTERVAL '30 days';
     ```
   - El cron matutino de Vercel (`0 10 * * *`) usa `GET /api/autos?action=maintenance`.

### 6.3. Autos Vendidos (`sold_at`)
- `sold_at`: Columna timestamp nullable que registra cuándo se concretó la venta.
- `estado`: Conserva la condición física del vehículo (`Usado`, `Nuevo`, `Reservado`, `Disponible`). Ya **NO** admite el valor `'Vendido'` en escrituras ordinarias.
- El panel de administración separa claramente **Publicados**, **Vendidos** y **Papelera**.
- Los autos vendidos se preservan con sus fotos en la sección de ventas. Restaurarlos desde papelera conserva la venta previa. `unsell` vuelve a publicar las filas vendidas mediante `sold_at`. La clasificación también reconoce el valor histórico `estado = 'Vendido'`.

---

## 7. Carrusel Hero: 4 Ciclos y Rotación Horaria Determinística

### 7.1. Reglas de Negocio del Carrusel
- **4 Ciclos Estrictos (0, 1, 2, 3) con hasta 5 autos cada uno**:
  - **Ciclo 0 (Selección Principal)**: Autos destacados seleccionados manualmente por Miguel Cabás (3 a 5 autos).
  - **Ciclos 1, 2 y 3 (Automáticos o Personalizados)**: Si no se eligen manualmente, se autocompletan dinámicamente ordenando el inventario por precio efectivo descendente (`sortCarsByPriceDesc`).
- **Exclusión Mutua Absoluta**: **CERO DUPLICADOS ENTRE CICLOS**. Un auto en el Ciclo 0 no puede estar en el Ciclo 1, 2 o 3. Al autocompletar cupos, se filtran exclusivamente los autos que no hayan sido utilizados en ningún ciclo previo (`usedCarIds`).
- **Preferencia Horaria del Ciclo 0**: El Ciclo 0 rota día a día entre **Mañana (06-12), Tarde (12-18) y Noche (18-24)**; **NUNCA se muestra en la Madrugada (00-06)**.

### 7.2. Matriz de Rotación Balanceada en el Cliente (`src/lib/carouselRotation.ts`)
Para no requerir funciones serverless ni consultas extra a Neon, el navegador calcula el ciclo activo de forma determinística según el día y la hora:

| Franja Horaria | Patrón Día 0 | Patrón Día 1 | Patrón Día 2 |
| :--- | :---: | :---: | :---: |
| **Madrugada (00:00 a 06:00)** | Ciclo 1 | Ciclo 2 | Ciclo 3 |
| **Mañana (06:00 a 12:00)** | **Ciclo 0 (Principal)** | Ciclo 3 | Ciclo 2 |
| **Tarde (12:00 a 18:00)** | Ciclo 2 | **Ciclo 0 (Principal)** | Ciclo 1 |
| **Noche (18:00 a 24:00)** | Ciclo 3 | Ciclo 1 | **Ciclo 0 (Principal)** |

*Nota*: Nótese que el Ciclo 0 nunca coincide con la Madrugada en ningún patrón.

---

## 8. Ecosistema CentroAI: Asesor Virtual y Tecnologías de Voz

### 8.1. Identidad y Políticas Comerciales
- **Representación**: CentroAI es el asesor comercial digital de Centronea Automotores en Av. Alvear 599, Resistencia, Chaco, en representación de Miguel Cabás.
- **Tono**: Rioplatense cordial, cercano, transparente y profesional (trato de *"vos"*).
- **Políticas Comerciales Estrictas**:
  - **Cero Garantías Mágicas**: La agencia entrega vehículos con documentación al día y verificación mecánica transparente; no inventar pólizas extendidas inexistentes.
  - **Cero Promesas de Financiación Fija**: Toda financiación prendaria o toma de permuta se evalúa caso por caso en la agencia. Si el auto cuenta con placa publicitaria de financiación, rigen esas condiciones con prioridad.

### 8.2. Inyección de Contexto Activo de Vehículo en 0 ms
- En la ficha del vehículo (`/auto/:id`), `src/lib/activeCarContext.ts` resuelve síncronamente la entidad del vehículo desde el estado de navegación de React Router o el snapshot de `catalogCache.ts`, sin provocar llamadas de red.
- **Saludo Personalizado**: *"¡Hola! Soy CentroAI 🚗🤖 ¿En qué te puedo orientar sobre este Toyota Corolla 2022?"*.
- **Sugerencias Rápidas Dinámicas**: Botones de consulta frecuente contextualizados al auto en pantalla.
- **Inyección en Servidor**: Al enviar una consulta, `api/chat.ts` recibe `currentCarId`, localiza el vehículo en memoria e inyecta la etiqueta `<user_current_context>` en el System Prompt, permitiendo a la IA responder con total precisión a preguntas como *"¿Cuánto vale este auto?"* o *"¿Qué detalles tiene?"*.

### 8.3. Modos de Audio y Voz
1. **Búsqueda por Voz en Portada (`src/components/SearchBar.tsx` y `src/hooks/useVoiceInput.ts`)**:
   - Micrófono integrado en la barra de búsqueda principal.
   - `useVoiceInput` usa los puertos `AudioCapture` y `TranscriptionService`. Publica un texto final a la búsqueda desde Web Speech o mediante `/api/transcribe` si no recibió texto del navegador. Web Speech depende de las capacidades y el servicio del navegador. [Secuencia de dictado](uml/svg/uc-12-dictado.svg)
   - Desplazamiento horizontal automático mientras se dicta, respetando estrictamente la Regla 3 (sin alterar `window.scrollY`).
2. **Modo Dictado en Widget de Chat (`src/components/chat/ChatInputForm.tsx`)**:
   - Micrófono para dictar mensajes con auto-envío opcional al finalizar la locución.
3. **Dictado de alta y edición (`src/components/admin/AdminVoiceAssistant.tsx`)**:
   - La primera vista previa autenticada puede comenzar a los 1,4 s si no llegó texto de Web Speech. Si el navegador ya entrega texto, se usa un intervalo de gracia de 1,6 s. `AudioCapture` toma muestras de la misma pista y arma un WAV completo mediante `AudioWorklet`, a partir de los primeros veinte segundos. En navegadores sin ese soporte usa los fragmentos del grabador. Hace hasta seis intentos en serie y descarta marcas de silencio o despedidas espurias. Las vistas previas usan la última política de modelos conocida por la instancia mientras la actualizan. Si la instancia acaba de arrancar, se apoya en la política predeterminada hasta recibir la configuración.
   - Al terminar, transcribe el audio completo con la política vigente y conserva el texto visible. Marca y modelo actúan como vocabulario orientativo. Si el proveedor reporta baja confianza, puede probar el siguiente modelo configurado. El asistente recibe el resultado y, cuando difiere, el texto provisional de la misma grabación como ayuda para corregir pronunciación. La instrucción final determina qué campos editar. Si hay cifras contradictorias, se pide confirmación.
   - CentroAI puede orientar con conocimiento técnico general del modelo y explicar qué depende de la versión, el año y el mercado argentino. Para una unidad publicada, prevalece su ficha. El asistente admin entrega referencias sin confirmar en su respuesta y deja el borrador intacto ante una consulta técnica.
### 8.4. Sanitización y Derivación a WhatsApp
- **Erradicación de Tablas Markdown (`src/lib/chatMarkdownCleaner.ts`)**: Las tablas con pipes (`|`) se desbordan en pantallas móviles (320px–420px). El limpiador las transforma determinísticamente en viñetas fluidas:
  ```markdown
  • **Motor**: 1.8 Nafta
  • **Transmisión**: Automática CVT
  ```
- **Extracción de Intenciones para WhatsApp (`src/lib/chatContextExtractor.ts`)**: Analiza la conversación y sintetiza la intención comercial en un mensaje de WhatsApp ultraconciso (entre 90 y 130 caracteres) para Miguel Cabás:
  - *"Hola Miguel, te consulto por el Corolla 2022 y entregar mi Gol 2018 en permuta."*

### 8.5. Analizador de Flyers Publicitarios de Financiación (`api/_services/flyerAnalysisService.ts`)
- Escanea las candidatas desde la última hacia la primera y reutiliza los negativos confirmados. [Secuencia OCR](uml/svg/uc-14-ocr.svg)
- Detecta mediante OCR multimodal con Google Gemini si la imagen es una placa gráfica oficial con condiciones de financiación.
- Extrae entrega mínima, cuotas fijas/variables y gastos de transferencia, guardándolos en la columna `financiacion_detalle` de la base de datos.
- Se ejecuta en segundo plano con `waitUntil(task)` en Vercel al crear o actualizar un auto, y es auditado por el cron matutino diario.

### 8.6. Auditoría y Métricas en Admin (`chat_logs`)
- Cada interacción deja un evento asíncrono en `chat_logs` con el modelo, la señal de integridad y el tamaño de la entrada y la salida. Los textos no se guardan en eventos nuevos.
- Función `auditResponseIntegrity`: Evalúa si la respuesta prometió garantías inexistentes, inventó autos fuera de stock o fijó tasas de interés no autorizadas, activando la bandera `flag_riesgo: true` para su revisión en el panel de administración.

### 8.7. Perfiles de modelos, consumo y revisión del inventario

La política activa de CentroAI se administra desde Neon. Las rutas resuelven modelos por caso de uso mediante adaptadores para Gemini y Groq. Los perfiles editables conviven con una vista SQL de consumo y una revisión privada del catálogo. [Arquitectura y manual operativo](centroai-modelos.md)

---

## 9. Gestión Administrativa y Bimonetaria

### 9.1. Cotización USD/ARS Centralizada
- La cotización oficial del dólar se administra centralizadamente desde `/api/config` (`usd_to_ars_rate`).
- Se almacena en la tabla `configuracion` y se consume en el frontend mediante `ConfigContext` (`useConfig()`).
- Actualizar la cotización invalida las consultas locales correspondientes. El stock y el orden público conservan la cotización de su snapshot SQL hasta revalidar la respuesta. [Secuencia de configuración](uml/svg/uc-09-configuracion.svg)

### 9.2. Filtros de Catálogo y Búsqueda Inteligente
- **Búsqueda Multi-Token**: En `autosRepository.js`, las consultas de texto se normalizan sin acentos, eliminan stop-words en español y buscan coincidencias en marca, modelo, descripción, año, color y transmisión (detectando patrones como `CVT`, `AT`, `automática`, `manual`).
- **Filtros Soportados**:
  - Marca y modelo.
  - Tipo de vehículo (`auto`, `moto`, `camioneta`, `utilitario`).
  - Condición (`Usado`, `Nuevo`).
  - Rango de precios en USD o ARS (con conversión dinámica según cotización).
  - Ordenamiento (`price_desc`, `price_asc`, `year_desc`, `year_asc`, `published_desc`, `published_asc`, `created_desc`, `created_asc`).
  - El inventario administrativo ofrece solo última actualización (`updated_at`) y fecha de carga (`fecha_agregacion`) en publicados, con botones directos y sentido ascendente o descendente; vendidos y papelera usan siempre `sold_at DESC` y `deleted_at DESC`, respectivamente.
  - Exclusión estricta de papelera y vendidos en vistas públicas.

### 9.3. Carga de Imágenes Optimizada
- El cliente comprime las imágenes mediante Canvas (generando WebP/JPG) antes de subirlas a Cloudflare R2, reduciendo el ancho de banda y el tiempo de respuesta.
- Sistema Drag-and-Drop accesible con `@dnd-kit` para reordenar las fotos del vehículo.
- El recorte se confirma sólo cuando la posición conserva la URL original. El historial privado sostiene las versiones anteriores de la foto mientras estén referenciadas. Quitar esas referencias permite encolar limpieza en `media_cleanup_jobs`. [Secuencia de recorte](uml/svg/uc-06-recorte.svg)
- El coordinador de guardados recibe la escritura como función y mantiene su estado en RAM por sesión. Serializa edición y recorte de una misma ficha y reserva una operación de alta. Las pantallas muestran progreso y permiten cambiar de sección. Errores tardíos conservan el borrador en el formulario, o restauran la foto anterior en la galería. La confirmación depende del recibo validado de la API. [Secuencia del guardado](uml/svg/uc-05-guardar-vehiculo.svg)

---

## 10. Comandos de Validación y Control de Calidad

Antes de realizar despliegues o considerar completada cualquier tarea técnica en el repositorio de Centronea, es **obligatorio** ejecutar y verificar la suite completa de calidad:

1. **Pruebas Unitarias y de Integración**:
   ```sh
   npm test
   ```
   *Verificar que pasen las pruebas vigentes de Vitest.*
2. **Chequeo de Tipos TypeScript**:
   ```sh
   npm run check:types
   ```
   *Comprobar consistencia de tipos con `tsc -p tsconfig.json`.*
3. **Control de Estilo y Linters**:
   ```sh
   npm run lint
   ```
   *Validar con ESLint asegurando `--max-warnings=0`.*
4. **Presupuesto de Bundle y Rendimiento**:
   ```sh
   npm run check:performance
   ```
   *Comprobar que el bundle inicial permanezca optimizado (máximo 150 KiB gzip, medidos por archivo) y que no se incluyan dependencias pesadas en la portada.*
5. **Auditoría de Variables de Entorno**:
   ```sh
   npm run check:production-env
   ```
   *Validar la presencia y consistencia de todas las variables críticas de producción.*

### Actualización del detalle de financiación y consultas de stock

El detalle de financiación identifica su origen mediante `autos.financiacion_foto_url`. La migración `010_financing_photo_tracking.sql` sustituye el disparador que comparaba el orden del arreglo por una comparación del contenido de sus URLs. Las candidatas y negativas verificadas se guardan en `flyer_analysis_jobs`; no se agrega una función pública ni otra cola. Retirar la placa invalida el detalle en la misma transacción. Retirar una foto diferente conserva un origen vigente; incorporar fotos revisa las nuevas. El barrido recorre desde la última hacia la primera, sin limitarse a dos posiciones, y sólo publica resultados de una reserva propia y de fotos vigentes. Un error de visión no se transforma en ausencia de financiación.

Para el stock de hasta 100 vehículos, la respuesta canónica pública incluye `catalogData` junto con la primera página compatible. Los filtros y las páginas usan el conjunto completo en memoria, comparten la normalización con SQL y conservan cotización y revisión del snapshot. La persistencia pública mantiene la clave v3 y 24 h de retención. El conjunto privado vive en RAM por sesión y alimenta las secciones y las fichas administrativas completas. Las mutaciones, las revisiones nuevas y la vuelta al admin invalidan las consultas correspondientes. [Secuencia del inventario privado](uml/svg/uc-04-inventario.svg)

### Activación del dominio de fotos y controles operativos

1. Aplicar la migración `013_delay_catalog_photo_cleanup.sql` en staging antes del despliegue. Confirma que una baja física encola la foto y el cron existente la puede retirar sólo cuando vence la espera. Las compensaciones de fotos que nunca se publicaron conservan el intento inmediato.
2. Conectar un dominio propio al bucket existente, habilitar caché para imágenes y permitir `GET`/`HEAD` desde el origen de la web mediante CORS. Configurar la nueva base HTTPS en `R2_PUBLIC_URL` y las bases anteriores del **mismo bucket** en `R2_LEGACY_PUBLIC_URLS`, también durante el build para admitir ambos orígenes en CSP. Conservar el dominio anterior operativo durante la transición. Las respuestas públicas usan la base principal y las operaciones administrativas conservan las URLs originales para comparar revisiones e historial. No desactivar el origen anterior mientras queden referencias almacenadas o respuestas en caché que lo usen.
3. En staging, abrir una foto anterior, recortarla, restaurar su historial y confirmar que un objeto con referencias en cualquiera de los dos dominios no se borra. Repetir un GET de la foto nueva y observar `CF-Cache-Status` y `Access-Control-Allow-Origin`. En la API, comprobar una única llamada inicial a `/api/autos` y la cabecera `x-vercel-cache` al repetirla.
4. En DevTools se registran `centronea:admin:photo-prepare`, `photo-upload` y `vehicle-save`. Las respuestas privadas de subida, recorte alternativo y guardado exponen `Server-Timing`. Comparar preparación, transferencia y guardado en móvil antes de evaluar una nueva forma de carga o reducir TTL del servidor. Usar métricas reales para revisar cuánto tarda una edición en aparecer fuera del admin.
5. El registro nuevo de CentroAI conserva modelo, indicador de integridad y tamaños de mensajes sin almacenar su contenido. Si se necesita correlación, definir `CHAT_AUDIT_HMAC_KEY` para guardar identificadores seudonimizados. `CHAT_AUDIT_RETENTION_DAYS` habilita la retención en el cron existente (1 a 90 días, hasta 1000 filas por ejecución). Confirmar el limitador compartido y las alertas de consumo en el entorno de despliegue.
