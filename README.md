# Centronea

Plataforma web de catálogo automotor de alto rendimiento, optimizada bajo normativas internacionales (**ISO/IEC 25010:2023**, **RFC 9111**, **W3C Web Vitals**) y arquitectura limpia (**SOLID / GRASP**). Desarrollada con React 19, Vite 6, Vercel Serverless Functions, Neon PostgreSQL, Cloudflare R2 y el asistente inteligente **CentroAI** con streaming y voz neural en tiempo real.

---

## 🚀 Stack Tecnológico

* **Frontend:** React 19, Vite 6, Tailwind CSS (Glassmorphism VisionOS), Framer Motion, React Router DOM 7.
* **Backend (API REST Serverless):** Vercel Serverless Functions (`api/*`) en Node.js, validadas con Zod.
* **Base de Datos:** Neon PostgreSQL Serverless (`@neondatabase/serverless`) sobre HTTP sin estado.
* **Almacenamiento de Fotos:** Cloudflare R2 (Compatible AWS S3 con `@aws-sdk/client-s3`) con **costo de egreso $0** y cabeceras inmutables.
* **Caché y Red:** Vercel Edge Network CDN (políticas RFC 9111 de 24 horas y 7 días SWR) + Caché en RAM Serverless (TTL) + Caché de cliente SWR (`sessionStorage`).
* **Inteligencia Artificial y Streaming:** Vercel AI SDK (`ai`), Gemini 2.5 Flash con conmutación automática de alta disponibilidad a Groq (Llama 3.3 70B Versatile).
* **Voz Neural (TTS):** Microsoft Edge TTS (`MsEdgeTTS`) voz rioplatense Tomás con fallback Google TTS y soporte de Edge Caching vía GET.
* **Control de Abuso (Rate Limiter):** Upstash Redis (Sliding Window Algorithm) con fallback seguro en memoria para chat y autenticación admin.
* **Seguridad:** Autenticación JWT sin estado (`jose`), cabeceras estrictas de seguridad (HSTS 2 años con preload, X-Frame-Options, nosniff, Referrer-Policy), comparación criptográfica timing-safe de contraseñas y rate limiting en login.
* **SEO y Redes Sociales:** Generación de `robots.txt`, `sitemap.xml` dinámico con caché perimetral, marcado estructurado Schema.org (`AutoDealer` y `Car`) y despachador OpenGraph para rastreadores de WhatsApp y redes.
* **Pruebas Automatizadas:** Vitest para validación de esquemas Zod, rate limiters, helpers criptográficos y seguridad.

---

## ⚡ Rendimiento y Arquitectura de Caché (ISO/IEC 25010)

Para garantizar tiempos de respuesta ultra-rápidos y eliminar el arranque en frío (*Cold Start*) de Neon DB:

1. **Caché en Cliente (SWR - 0ms):** La primera pantalla del catálogo y la navegación a la ficha de detalle de vehículos se hidratan al instante desde `sessionStorage` y `state` en **0ms**, revalidando en segundo plano sin parpadeo de skeleton.
2. **Code Splitting Dinámico (-75% Entry Chunk):** Desacople de la ventana de chat interactiva (`ChatWindow.jsx`) y reconocimiento de voz vía `React.lazy()`. El chunk inicial crítico descendió de **91 kB a 22.8 kB**, maximizando las métricas de INP y TBT.
3. **División Granular de Rollup Chunks:** Aislamiento de `@dnd-kit` (`vendor-dnd`) y `swiper` (`vendor-swiper`), reduciendo el paquete central `vendor-react` en **-25.7%** (de 317 kB a 235 kB) y aligerando la carga inicial de `Home.jsx` a solo 21 kB.
4. **Carga No Bloqueante de Tipografías:** Google Fonts desacoplado del camino crítico de renderizado (`font-display: swap` y media print) junto con pre-conexión anticipada a Cloudflare R2 (`pub-*.r2.dev`).
5. **Caché Perimetral Vercel Edge (15–25ms):** Cabeceras RFC 9111 con 24 horas de ventana SWR (`stale-while-revalidate=86400`). El 98% del tráfico público se sirve directamente desde la CDN perimetral.
6. **Caché en RAM de la Función (0.01ms):** Los repositorios de configuración y catálogo mantienen cachés en memoria con TTL de 5 a 15 minutos, auto-invalidadas de inmediato ante mutaciones del administrador.
7. **Consultas SQL Sargables en Neon:** Expresiones de filtrado por precio optimizadas para permitir escaneos de rango sobre índices B-Tree estándar (`idx_autos_precio`, `idx_autos_precio_ars`), evitando escaneos secuenciales en la base de datos.
8. **Logging Asíncrono en Background (`waitUntil`):** Auditoría y persistencia de logs de IA despachadas mediante `@vercel/functions` en segundo plano sin demorar la entrega del stream HTTP al usuario.
9. **Optimización LCP / CLS:** Las primeras tarjetas del catálogo cargan con `loading="eager"` y `fetchPriority="high"`, fijadas en contenedores con relación de aspecto `aspect-[16/10]`.
10. **Aislamiento de Scroll (`useScrollIsolation`):** Los modales del asistente IA y modo LIVE bloquean el desplazamiento accidental del catálogo de fondo en móviles y desktop.

---

## 📁 Estructura del Proyecto

```text
api/                     Backend Serverless en Vercel
  _lib/                  Utilidades (db.js, apiHandler.js, rateLimiter.js, auth.js)
  _repositories/         Capa de datos (autosRepository.js, configRepository.js, chatLogsRepository.js)
  _schemas/              Validaciones con esquemas Zod
  _services/             Lógica de negocio (chatService.js, storageService.js, aiModelRegistry.js)
  autos.js               GET (Catálogo público con caché Edge), POST (Crear auto)
  autos/[id].js          GET (Ficha técnica), PUT (Editar), DELETE (Eliminar)
  autos/[id]/fotos.js    GET (Listado de fotos de la unidad)
  chat.js                POST (Streaming HTTP chunked de CentroAI + auditoría)
  config.js              GET (Cotización USD/ARS pública), PUT (Actualizar)
  login.js               POST (Autenticación JWT con rate limit y timing-safe check)
  og-preview.js          GET (OpenGraph HTML optimizado para bots de WhatsApp/redes)
  sitemap.js             GET (Sitemap XML dinámico para motores de búsqueda)
  tts.js                 GET/POST (Síntesis de voz neural con Edge Caching)
  upload.js              POST (Subida directa a Cloudflare R2 vía S3 API)
docs/                    Documentación técnica exhaustiva
  arquitectura.md        Diagrama de bloques, flujos y diseño de software
  especificaciones_y_requisitos.md  Requerimientos funcionales, no funcionales y SOLID/GRASP
  rendimiento_y_cache.md  Evaluación de estándares ISO/IEC 25010 y matriz de caché
public/                  Archivos estáticos servidos en la raíz
  robots.txt             Directivas de indexación y exclusión de rutas privadas
src/                     Frontend SPA en React 19 + Vite 6
  components/            Componentes UI (CarCard, CatalogSection, ChatAgent, CentroAILiveModal, etc.)
  contexts/              Contextos globales (ConfigContext para cotizaciones)
  hooks/                 Controladores React (useAutosCatalog, useHeroCarousel, usePageSeo, etc.)
  lib/                   Normalizadores de datos y cliente HTTP unificado (apiClient.js)
  pages/                 Vistas principales (Home, CarDetail, AdminPanel, Login)
  services/              Servicios de hardware de audio y transcripción
tests/                   Suite de pruebas automatizadas con Vitest
  api/                   Pruebas unitarias de esquemas Zod, rate limiting y seguridad
```

---

## 🛠️ Desarrollo Local

### 1. Requisitos
* Node.js >= 20.0.0
* npm >= 10.0.0

```bash
npm install
```

### 2. Variables de Entorno (`.env.local`)
Crea un archivo `.env.local` en la raíz (no se commitea):

```env
# Conexión a Neon PostgreSQL
DATABASE_URL="postgresql://usuario:password@host/database?sslmode=require"

# Almacenamiento Cloudflare R2
R2_ACCESS_KEY_ID="tu_access_key"
R2_SECRET_ACCESS_KEY="tu_secret_key"
R2_ACCOUNT_ID="tu_account_id"
R2_BUCKET_NAME="centronea-fotos"
R2_PUBLIC_URL="https://pub-xxxxxx.r2.dev"

# Autenticación y Seguridad Admin
ADMIN_JWT_SECRET="clave_secreta_jwt_muy_segura_de_al_menos_32_caracteres"
ADMIN_USERNAME="admin"
ADMIN_PASSWORD="password_seguro"

# Inteligencia Artificial (CentroAI)
GOOGLE_GENERATIVE_AI_API_KEY="AIzaSy..."
GROQ_API_KEY="gsk_..."

# Rate Limiting (Opcional - Upstash Redis)
UPSTASH_REDIS_REST_URL="https://...upstash.io"
UPSTASH_REDIS_REST_TOKEN="AXXX..."
```

### 3. Ejecución y Pruebas
Para desarrollo local con emulación de funciones serverless:
```bash
npm run dev      # Inicia Vite con middleware serverless integrado en http://localhost:5173
vercel dev       # Emulador oficial CLI de Vercel en http://localhost:3000
```

Para ejecutar la suite de pruebas automatizadas con Vitest:
```bash
npm test         # Ejecuta 18 pruebas unitarias (esquemas Zod, rate limiter, seguridad)
```

Para compilar para producción:
```bash
npm run build    # Compila el bundle optimizado con Rollup y code-splitting fino
```

---

## 🗄️ Esquema de Base de Datos (Neon PostgreSQL)

```sql
-- 1. Tabla de Vehículos
CREATE TABLE autos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    marca TEXT NOT NULL,
    modelo TEXT NOT NULL,
    anio INTEGER NOT NULL,
    kilometros INTEGER NOT NULL,
    precio NUMERIC,
    precio_ars NUMERIC,
    descripcion TEXT,
    estado TEXT DEFAULT 'Disponible',
    fotos JSONB DEFAULT '[]'::jsonb,
    creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabla de Configuración Global
CREATE TABLE configuracion (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL,
    actualizado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO configuracion (clave, valor) VALUES ('usd_to_ars_rate', '1450') ON CONFLICT DO NOTHING;

-- 3. Tabla de Auditoría de IA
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

-- Índices de Rendimiento Recomendados
CREATE INDEX IF NOT EXISTS idx_autos_estado ON autos (estado);
CREATE INDEX IF NOT EXISTS idx_autos_precio ON autos (precio);
CREATE INDEX IF NOT EXISTS idx_autos_anio ON autos (anio);
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_autos_search_trgm ON autos USING gin (
  (marca || ' ' || modelo || ' ' || COALESCE(anio::text, '')) gin_trgm_ops
);
```

---

## 🚀 Despliegue en Producción (Vercel)

El repositorio está configurado de forma nativa para despliegues continuos en **Vercel**:
* Configura las mismas variables de entorno desde el panel de Vercel Settings -> Environment Variables.
* `vercel.json` aplica cabeceras de seguridad estrictas (X-Frame-Options, CSP, nosniff) y reescribe el ruteo SPA sin interferir con `/api/*`.
* Los assets estáticos se entregan con compresión Brotli/Gzip automática y Edge Caching global.

