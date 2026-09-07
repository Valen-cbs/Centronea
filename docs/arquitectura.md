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
   * **Tailwind CSS:** Estilos con estética Glassmorphism (VisionOS).
   * **Framer Motion:** Animaciones a 60fps con control de scroll isolation.
   * **React Router DOM 7:** Ruteo SPA del lado del cliente.

2. **Backend (API REST Serverless):**
   * **Vercel Serverless Functions (`/api/*`):** Endpoints desacoplados ejecutados bajo demanda en Node.js.
   * **Enrutador unificado (`_lib/apiHandler.js`):** Manejo centralizado de métodos HTTP, validación con Zod, autenticación JWT y normalización de errores.
   * **Autenticación:** JWT vía librería `jose`, verificado sin estado en milisegundos.

3. **Base de Datos (PostgreSQL):**
   * **Neon PostgreSQL Serverless:** Conexión vía protocolo SQL sobre HTTP (`@neondatabase/serverless`), eliminando el riesgo de saturación del pool de conexiones.
   * **Tablas:** `autos` (catálogo e inventario), `configuracion` (parámetros globales), `chat_logs` (auditoría de conversaciones de IA).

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
1. El usuario accede a la web. Vercel Edge entrega el HTML y los bundles estáticos minificados.
2. El hook `useAutosCatalog` dispara `api.get('/api/autos')`.
3. **Paso por Vercel Edge:** Si la consulta (con sus parámetros de filtro y página) ya fue solicitada en los últimos 60 segundos por cualquier visitante, el nodo perimetral devuelve la respuesta JSON en ~20ms sin activar funciones serverless ni la base de datos.
4. **Revalidación en segundo plano (`stale-while-revalidate`):** Entre el segundo 60 y las 24 horas, Vercel entrega la respuesta guardada de inmediato y ejecuta en segundo plano la función para refrescar la caché con Neon.
5. **Caché en Navegador (`max-age=15`):** Si el usuario entra al detalle de un auto y vuelve atrás, el catálogo se reconstruye en 0ms desde el disco/memoria del navegador.
6. **Entrega de Fotos:** Las fotos no viajan en el payload JSON; el catálogo solo incluye la URL pública de la primera foto. El navegador la descarga en paralelo directamente desde Cloudflare R2 CDN.

### 2.2. Panel de Administración y Mutaciones
1. El administrador inicia sesión en `/admin` mediante `/api/login` (verificación de credenciales con delay anti-fuerza bruta).
2. Se emite un JWT que se conserva en la sesión del administrador.
3. Para operaciones `POST`, `PUT`, `DELETE` en `/api/autos` o `/api/config`:
   * No se aplica caché Edge (todas las mutaciones son inmediatas).
   * La caché interna en memoria de la función Serverless se invalida al instante (`updateConfig`).

### 2.3. Asistente CentroAI (Chat y Modo Live)
1. El usuario envía un mensaje de texto o audio (vía Web Speech API / dictado).
2. Se valida el rate limit en `/api/chat` (máximo 10 mensajes por minuto por IP).
3. Se recupera el contexto de stock de autos disponibles desde `chatService.js` (con TTL de 60s en memoria para no bombardear a Neon).
4. Se genera el stream HTTP de texto continuo hacia la interfaz.
5. Al terminar la generación de tokens, el stream se cierra con `res.end()` para liberar la interfaz del usuario inmediatamente, y se registra la auditoría en la tabla `chat_logs` de forma asíncrona.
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
    kilometros INTEGER NOT NULL,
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
| `/api/autos` | `GET` | 15 seg | 60 seg | 24 horas | Catálogo público: alta lectura, cambios poco frecuentes. |
| `/api/autos/[id]` | `GET` | 30 seg | 120 seg | 24 horas | Ficha técnica individual del vehículo. |
| `/api/autos/[id]/fotos` | `GET` | 60 seg | 300 seg | 24 horas | Listado de URLs de fotos del auto. |
| `/api/config` | `GET` | 60 seg | 300 seg | 24 horas | Cotización USD y carrusel; baja tasa de cambio. |
| `/api/tts` (texto < 500 car.) | `GET` | 24 horas | 24 horas | No | Audios de voz neural; idénticos para el mismo texto. |
| `/api/chat` | `POST` | No (`no-cache`) | No | No | Streaming interactivo en tiempo real con SSE/Chunked. |
| Cloudflare R2 Fotos | `GET` | 1 año (`immutable`) | 1 año | No | Imágenes estáticas hash/timestamped en el bucket. |
