# Arquitectura del Sistema Centronea

Este documento describe la arquitectura de software, infraestructura y decisiones de diseño del proyecto **Centronea** (versión 2.0+).

---

## 1. Stack Tecnológico e Infraestructura

Centronea opera bajo un esquema _Serverless_ distribuido de alto rendimiento y bajo costo, delegando cada responsabilidad en el proveedor óptimo:

```
[ Cliente Web / Móvil (SPA React 19 + Vite) ]
          │
          ├── (1) Fotos de alta resolución (WebP/JPG) ──► [ Cloudflare R2 + CDN ] (~15-30ms, Egress $0)
          │
          ├── (2) Rutas estáticas y API REST ───────────► [ Vercel Edge CDN ] (~15-30ms)
          │                                                    │ (Cache Miss / Revalidación)
          │                                                    ▼
          │                                             [ Vercel Serverless Functions ] (Node.js)
          │                                                    │ (Caché RAM Serverless: 0.01ms)
          │                                                    ▼
          │                                             [ Neon PostgreSQL Serverless ] (SQL/HTTP)
          │
          └── (3) Asistente CentroAI (Chat + Voz) ──────► [ Vercel Function (Streaming HTTP) ]
                                                               │
                                                               ├──► Upstash Redis (Rate Limiting)
                                                               ├──► Google Gemini / Groq (IA Text Stream)
                                                               └──► Microsoft Azure / Google (TTS Neural)
```

1. **Frontend (Cliente):**
   * **React 19 + Vite 6:** Motor de la Single Page Application (SPA).
   * **Code Splitting Dinámico:** Desacople del componente interactivo de chat (`ChatWindow.jsx`) y reconocimiento de voz mediante `React.lazy()` y prefetch preventivo en hover.
   * **Tailwind CSS:** Estilos con estética Glassmorphism (VisionOS).
   * **Framer Motion:** Animaciones a 60fps con control de scroll isolation.
   * **React Router DOM 7:** Ruteo SPA del lado del cliente con propagación de estado optimista para navegación en 0ms.

2. **Backend (API REST Serverless):**
   * **Vercel Serverless Functions (`/api/*`):** Endpoints desacoplados ejecutados bajo demanda en Node.js.
   * **Background Task Dispatching (`@vercel/functions`):** Uso de `waitUntil` para auditoría y logging post-respuesta sin bloquear streams HTTP.
   * **Enrutador unificado (`_lib/apiHandler.js`):** Manejo centralizado de métodos HTTP, validación con Zod, autenticación JWT y normalización de errores.
   * **Autenticación:** JWT vía librería `jose`, verificado sin estado en milisegundos.

3. **Base de Datos (PostgreSQL):**
   * **Neon PostgreSQL Serverless:** Conexión vía protocolo SQL sobre HTTP (`@neondatabase/serverless`), eliminando el riesgo de saturación del pool de conexiones.
   * **Tablas:** `autos` (catálogo e inventario), `configuracion` (parámetros globales), `chat_logs` (auditoría de conversaciones de IA).
   * **Consultas Sargables:** Cláusulas de filtrado por precio optimizadas para index range scans en `precio` y `precio_ars`.

4. **Almacenamiento Multimedia (Object Storage):**
   * **Cloudflare R2:** Compatible con la API AWS S3 (`@aws-sdk/client-s3`).
   * **Costo de egreso $0:** Ancho de banda ilimitado para descargas de imágenes.
   * **Inmutabilidad:** Cabecera `Cache-Control: public, max-age=31536000, immutable`.

5. **Inteligencia Artificial y Voz (CentroAI):**
   * **Vercel AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/openai`):** Streaming HTTP chunked en tiempo real.
   * **Multi-Model Fallback:** Gemini 2.5 Flash como proveedor primario; conmutación automática e imperceptible hacia Groq (Llama 3.3 70B Versatile) en caso de cuota agotada o latencia.
   * **Síntesis de Voz Neural:** Microsoft Edge TTS (`MsEdgeTTS`) en español rioplatense (voz Tomás) con fallback de alta disponibilidad a Google Translate TTS.
   * **Protección Anti-Abuso:** Upstash Redis (Sliding Window Rate Limiter) con fallback seguro en memoria RAM.

---

## 2. Flujo de Datos y Ciclo de Vida

### 2.1. Navegación del Catálogo Público
1. El usuario accede a la web. Vercel Edge entrega el HTML y los bundles estáticos minificados (con un chunk crítico de solo ~22 kB).
2. El hook `useAutosCatalog` dispara `api.get('/api/autos')`.
3. **Paso por Vercel Edge:** Si la consulta ya fue solicitada en los últimos 2 minutos por cualquier visitante, el nodo perimetral devuelve la respuesta JSON en ~15-25ms sin activar funciones serverless ni la base de datos.
4. **Revalidación en segundo plano (`stale-while-revalidate`):** Durante una ventana de 24 horas, Vercel entrega la respuesta en caché de inmediato y refresca los datos con Neon en segundo plano.
5. **Caché en Navegador (`max-age=60`):** En retrocesos de página, el catálogo se reconstruye en 0ms desde memoria local/sessionStorage.
6. **Entrega de Fotos:** Las fotos no viajan completas en el catálogo general; solo se entrega la primera foto de portada (`ARRAY[fotos[1]]`), reduciendo el JSON un ~70%. El navegador la descarga directamente desde Cloudflare R2 CDN.
7. **Navegación Instantánea a Detalle (0ms):** Al hacer clic en un auto, `CarCard` o `HeroSection` transmiten el auto mediante `state: { auto: car }`. `useAutoDetail` monta inmediatamente los datos existentes sin mostrar skeleton screen mientras descarga la galería completa en background.

### 2.2. Panel de Administración y Mutaciones
1. El administrador inicia sesión en `/admin` mediante `/api/login` (verificación de credenciales con delay anti-fuerza bruta).
2. Se emite un JWT que se conserva en la sesión del administrador.
3. Para operaciones `POST`, `PUT`, `DELETE` en `/api/autos` o `/api/config`:
   * No se aplica caché Edge (`no-store, no-cache, must-revalidate`).
   * La caché interna en memoria de la función Serverless se invalida al instante (`invalidateCatalogCache()`).

### 2.3. Asistente CentroAI (Chat y Modo Live)
1. El usuario envía un mensaje de texto o audio (vía Web Speech API / dictado).
2. Se valida el rate limit en `/api/chat` (máximo 10 mensajes por minuto por IP).
3. Se recupera el contexto de stock de autos disponibles desde `autosRepository.js` (con TTL de 5 minutos en memoria para no saturar a Neon).
4. Se genera el stream HTTP de texto continuo hacia la interfaz.
5. Al terminar la generación de tokens, el stream se cierra con `res.end()` y se despacha la auditoría post-respuesta mediante `waitUntil` de `@vercel/functions`, liberando al cliente sin retrasos.
6. En modo de voz / LIVE, el audio se solicita vía `GET /api/tts?text=...&voice=...`, permitiendo a Vercel Edge CDN cachear el archivo MP3 sintetizado por 24 horas.

---

## 3. Esquema de Base de Datos (Neon PostgreSQL)

```sql
-- 1. Tabla de Vehículos
CREATE TABLE autos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    marca TEXT NOT NULL,
    modelo TEXT NOT NULL,
    anio INTEGER NOT NULL,
    kilometros INTEGER, -- Permite 0 para vehículos 'Nuevo' y null si no aplica
    precio NUMERIC,
    precio_ars NUMERIC,
    descripcion TEXT,
    estado TEXT DEFAULT 'Disponible',
    fotos JSONB DEFAULT '[]'::jsonb,
    creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabla de Configuración Global (Cotizaciones y Preferencias)
CREATE TABLE configuracion (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL,
    actualizado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3. Tabla de Logs de Auditoría del Agente IA
CREATE TABLE chat_logs (
    id SERIAL PRIMARY KEY,
    ip TEXT,
    session_id TEXT,
    user_message TEXT,
    ai_response TEXT,
    model_used TEXT,
    risk_flag BOOLEAN DEFAULT FALSE,
    metadata JSONB DEFAULT '{}'::jsonb,
    creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
```

### Índices de Rendimiento Recomendados
```sql
CREATE INDEX IF NOT EXISTS idx_autos_estado ON autos (estado);
CREATE INDEX IF NOT EXISTS idx_autos_precio ON autos (precio);
CREATE INDEX IF NOT EXISTS idx_autos_precio_ars ON autos (precio_ars);
CREATE INDEX IF NOT EXISTS idx_autos_anio ON autos (anio);
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_autos_search_trgm ON autos USING gin (
  (marca || ' ' || modelo || ' ' || COALESCE(anio::text, '')) gin_trgm_ops
);
```

---

## 4. Matriz de Caché y Políticas HTTP

| Endpoint | Método | Caché Navegador | Caché Edge Vercel | Revalidación (SWR) | Justificación |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/autos` (Público) | `GET` | 60 seg | 120 seg | 24 horas | Catálogo público: alta lectura, cambios poco frecuentes. |
| `/api/autos/[id]` | `GET` | 60 seg | 120 seg | 24 horas | Ficha técnica individual del vehículo. |
| `/api/autos/[id]/fotos` | `GET` | 120 seg | 300 seg | 24 horas | Listado completo de fotos de la unidad. |
| `/api/config` | `GET` | 60 seg | 300 seg | 24 horas | Cotización USD y carrusel; baja tasa de cambio. |
| `/api/tts` (texto < 500 car.) | `GET` | 24 horas | 24 horas | No | Audios de voz neural; idénticos para el mismo texto. |
| `/api/sitemap` (`/sitemap.xml`) | `GET` | 1 hora | 4 horas | 24 horas | Índice XML de autos activos para buscadores. |
| `/api/og-preview` (Social Bots) | `GET` | 5 min | 30 min | 24 horas | Metadatos y tarjetas enriquecidas para WhatsApp/redes. |
| `/api/chat` | `POST` | No (`no-cache`) | No | No | Streaming interactivo en tiempo real con SSE/Chunked. |
| Cloudflare R2 Fotos | `GET` | 1 año (`immutable`) | 1 año | No | Imágenes estáticas hash/timestamped en el bucket. |

---

## 5. SEO Técnico, Rastreo y OpenGraph para Redes Sociales

1. **Rastreo e Indexación:**
   * [`public/robots.txt`](file:///home/valen/Centronea/public/robots.txt): Configuración explícita para motores de búsqueda, permitiendo el catálogo público y bloqueando `/admin`, `/login` y `/api/`.
   * [`api/sitemap.js`](file:///home/valen/Centronea/api/sitemap.js): Endpoint dinámico mapeado a `/sitemap.xml` vía Vercel rewrites con caché perimetral, que consulta las unidades activas en Neon DB y genera el estándar XML con prioridades calibradas.
2. **Soporte para Rastreadores de WhatsApp y Redes Sociales:**
   * Dado que los scrapers de WhatsApp, Facebook, Telegram, Twitter, LinkedIn y Discord no ejecutan JavaScript, se implementó [`api/og-preview.js`](file:///home/valen/Centronea/api/og-preview.js) asistido por una regla condicional en `vercel.json` (`has: user-agent`).
   * Cuando un bot solicita `/auto/:id`, el servidor devuelve un HTML ultraligero con `og:title`, `og:image` (foto de portada de Cloudflare R2), precio formateado y kilometraje, generando una previsualización atractiva al compartir vehículos.
3. **Marcado Estructurado Schema.org JSON-LD:**
   * Hook desacoplado [`src/hooks/usePageSeo.js`](file:///home/valen/Centronea/src/hooks/usePageSeo.js) que inyecta en tiempo real metadatos enriquecidos:
     * `schema.org/AutoDealer` en la página principal ([`Home.jsx`](file:///home/valen/Centronea/src/pages/Home.jsx)).
     * `schema.org/Car` en la ficha de detalle ([`CarDetail.jsx`](file:///home/valen/Centronea/src/pages/CarDetail.jsx)) con marca, modelo, año, kilometraje, fotos y ofertas de precio bimonetario.

---

## 6. Seguridad Perimetral, Cabeceras HTTP y Autenticación Defensiva

1. **Cabeceras Perimetrales Estrictas (`vercel.json`):**
   * **Strict-Transport-Security (HSTS):** Forzado de HTTPS con vigencia de 2 años (`max-age=63072000; includeSubDomains; preload`).
   * **X-Content-Type-Options:** `nosniff` para evitar ataques de sniffing MIME.
   * **Referrer-Policy:** `strict-origin-when-cross-origin` para privacidad de navegación.
   * **Permissions-Policy:** Control de dispositivos (`camera=(), microphone=(self), geolocation=()`).
   * **X-Frame-Options:** `SAMEORIGIN` para permitir la integración transparente de iframes institucionales propios (Google Maps, Looker Studio).
2. **Protección contra Fuerza Bruta en Autenticación (`api/login.js`):**
   * Rate limiting con algoritmo de ventana deslizante (`checkLoginRateLimit`) limitado a un máximo de **5 intentos por minuto por IP**. Ante exceso, responde con HTTP 429 y cabecera `Retry-After`.
3. **Resistencia a Ataques de Temporización (Timing Attacks):**
   * Validación de credenciales mediante `crypto.timingSafeEqual` sobre digests SHA-256 de longitud constante, anulando cualquier fuga por canal lateral.
4. **Soporte de Entorno Dual:**
   * Soporte unificado para `ADMIN_JWT_SECRET` y `JWT_SECRET` en la firma y verificación sin estado (`jose`).

---

## 7. Calidad de Software y Suite de Pruebas Automatizadas (Vitest)

El proyecto cuenta con una suite de pruebas unitarias configurada sobre **Vitest** ([`vitest.config.js`](file:///home/valen/Centronea/vitest.config.js)):
* **Validaciones Zod ([`tests/api/schemas.test.js`](file:///home/valen/Centronea/tests/api/schemas.test.js)):** Coerción de tipos, validación de rangos numéricos de precio/kilometraje/año, y obligatoriedad de fotografías.
* **Control de Tasa ([`tests/api/rateLimiter.test.js`](file:///home/valen/Centronea/tests/api/rateLimiter.test.js)):** Verificación del límite de 5 intentos para login, 10 para chat y aislamiento entre IPs.
* **Seguridad ([`tests/api/security.test.js`](file:///home/valen/Centronea/tests/api/security.test.js)):** Verificación de igualdad timing-safe y ciclo de vida de tokens JWT.
