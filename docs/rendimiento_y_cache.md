# Guía de Rendimiento, Caché y Flujo de Peticiones en Centronea

Este documento detalla la estrategia integral de optimización de rendimiento, latencia y arquitectura de caché implementada en **Centronea**, cubriendo desde el navegador del usuario hasta la base de datos PostgreSQL en Neon y el almacenamiento en Cloudflare R2.

---

## 1. Arquitectura de Caché Multicapa (Multi-Tier Caching)

Para lograr tiempos de respuesta de milisegundos y costos computacionales mínimos, Centronea implementa 5 capas de caché complementarias:

```
[ Capa 1: Navegador del Usuario ] ──────► RAM / Disco Local (0ms)
               │ (Cache Miss)
               ▼
[ Capa 2: Vercel Edge CDN ] ────────────► PoP más cercano (~15-30ms)
               │ (Cache Miss / Revalidación en segundo plano)
               ▼
[ Capa 3: Serverless Function RAM ] ────► In-Memory TTL Cache (0.01ms)
               │ (Datos volátiles o mutaciones)
               ▼
[ Capa 4: Neon PostgreSQL DB ] ─────────► Consultas SQL sobre HTTP (~100-200ms)
               ▲
               │
[ Capa 5: Cloudflare R2 (Assets) ] ─────► CDN Global Inmutable (~15-30ms, Egress $0)
```

---

## 2. Detalle por Capa de Infraestructura

### Capa 1: Navegador del Usuario (Browser HTTP Cache & Deduplicación)
* **Objetivo:** Responder en **0ms** cuando un usuario navega entre pantallas o vuelve atrás.
* **Cabecera `max-age`:** A diferencia de la configuración previa que solo usaba `s-maxage` (ignorado por navegadores privados), los endpoints ahora especifican `public, max-age=15` o `max-age=60`. Si el visitante hace clic en un auto y presiona "Atrás", el catálogo no genera tráfico de red.
* **Deduplicación de peticiones en vuelo (`src/lib/apiClient.js`):**
  Si dos componentes de React solicitan el mismo endpoint público de forma simultánea (ej. `GET /api/config` al montar la aplicación), el cliente intercepta la segunda llamada y reutiliza la misma promesa de red en memoria (`inFlightRequests`), evitando conexiones HTTP duplicadas al servidor.

### Capa 2: Vercel Edge CDN (Caché Perimetral Compartida)
* **Objetivo:** Que miles de usuarios compartan las respuestas ya computadas sin tocar funciones serverless.
* **Mecanismo `s-maxage` + `stale-while-revalidate`:**
  * `s-maxage=60`: Durante 60 segundos, la CDN entrega la versión en memoria perimetral (~15–30ms).
  * `stale-while-revalidate=86400`: Durante las siguientes 24 horas, Vercel entrega la respuesta en caché instantáneamente al usuario y dispara en segundo plano una invocación serverless para actualizar la memoria de la CDN. **El usuario final nunca sufre un arranque en frío (Cold Start)**.
* **Caché Edge en Síntesis de Voz (`/api/tts`):**
  Las peticiones de voz neural para frases cortas (< 500 caracteres) se envían mediante `GET /api/tts?text=...&voice=...` en lugar de `POST`. Como las CDN no cachean `POST`, este cambio permite que saludos recurrentes y respuestas de la IA se sirvan desde la Edge CDN en **20ms** en vez de demorar **800ms** llamando a Microsoft Azure TTS.

### Capa 3: Memoria RAM de Funciones Serverless (In-Memory TTL)
* **Objetivo:** Evitar viajes de red HTTP a Neon dentro de una misma instancia de función caliente.
* **Implementación (`api/_repositories/configRepository.js`):**
  `getAllConfig` y `getConfigValue` mantienen un mapa en la memoria del proceso Node.js con un TTL de 5 minutos (`CACHE_TTL_MS = 300000`).
  * **Problema resuelto:** Anteriormente, cada consulta al catálogo o al chat realizaba un `await getConfigValue('usd_to_ars_rate')` secuencial contra Neon antes de buscar los autos, sumando un viaje HTTP de ~100ms. Ahora toma **0.01ms**.
  * **Invalidación instantánea:** Al modificar la cotización mediante `updateConfig`, la memoria local se actualiza en el mismo instante, garantizando consistencia inmediata.
* **Contexto del Asistente IA (`api/_services/chatService.js`):**
  El catálogo disponible inyectado en el prompt del sistema se cachea durante 60 segundos en memoria (`getCachedAgentContext`), evitando que cada mensaje de chat vuelva a ejecutar queries masivas en la base de datos.

### Capa 4: Neon PostgreSQL (Base de Datos Relacional)
* **Conexión:** Se realiza mediante `@neondatabase/serverless` a través de HTTP sin estado (`neon(DATABASE_URL)`). Esto previene el agotamiento de conexiones concurrentes en entornos serverless.
* **Desacople de Streaming (`api/chat.js`):**
  Al terminar el stream de tokens generados por la IA, el endpoint ejecuta `res.end()` **antes** de esperar el guardado de auditoría en la tabla `chat_logs`. Esto reduce la latencia percibida por el usuario en **150 a 250ms**.
* **Índices de Base de Datos Recomendados:**
  ```sql
  -- Filtrado por estado de publicación
  CREATE INDEX IF NOT EXISTS idx_autos_estado ON autos (estado);

  -- Ordenamiento rápido por precio y año
  CREATE INDEX IF NOT EXISTS idx_autos_precio ON autos (precio);
  CREATE INDEX IF NOT EXISTS idx_autos_anio ON autos (anio);

  -- Búsqueda rápida de texto libre (marca, modelo, año) sin Seq Scan
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE INDEX IF NOT EXISTS idx_autos_search_trgm ON autos USING gin (
    (marca || ' ' || modelo || ' ' || COALESCE(anio::text, '')) gin_trgm_ops
  );
  ```

### Capa 5: Cloudflare R2 (Almacenamiento de Fotos)
* **Objetivo:** Aislamiento total de archivos binarios pesados.
* **Cero costo de descarga (Zero Egress):** A diferencia de AWS S3, Cloudflare R2 no factura por gigabytes transferidos al público.
* **Inmutabilidad:** Las imágenes subidas por el panel de administración se nombran con hashes únicos y se configuran con `Cache-Control: public, max-age=31536000, immutable`.
* **Beneficio para Neon:** Neon solo almacena un array JSONB de cadenas de texto (`["https://pub-xxxxxx.r2.dev/autos/..."]`). Ni un solo byte de imagen satura el ancho de banda de la base de datos ni de Vercel.

---

## 3. Matriz de Endpoints y Tiempos de Respuesta Estimados

| Endpoint | Método | Caché Navegador | Caché Edge Vercel | Latencia Cache Hit | Latencia Cache Miss |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/autos` | `GET` | 15s | 60s (SWR 24h) | **~15 - 30 ms** | ~120 - 250 ms |
| `/api/autos/[id]` | `GET` | 30s | 120s (SWR 24h) | **~15 - 25 ms** | ~90 - 180 ms |
| `/api/autos/[id]/fotos` | `GET` | 60s | 300s (SWR 24h) | **~15 - 25 ms** | ~80 - 150 ms |
| `/api/config` | `GET` | 60s | 300s (SWR 24h) | **~15 - 20 ms** | ~80 - 140 ms |
| `/api/tts` (texto < 500 car.) | `GET` | 24h | 24h | **~15 - 30 ms** | ~600 - 1100 ms |
| `/api/chat` (Streaming) | `POST` | No | No | N/A (Stream) | Primer chunk: ~250-450 ms |
| Fotos en Cloudflare R2 | `GET` | 1 año (Inmutable) | Global Cloudflare CDN | **~10 - 30 ms** | ~150 - 300 ms |

---

## 4. Optimizaciones en la Experiencia de Usuario (UI / Scroll Isolation)

* **Hook `useScrollIsolation`:**
  Previene que el scroll de la página de fondo (catálogo de autos) se mueva mientras el usuario interactúa con modales interactivos o sesiones de voz en vivo (`CentroAILiveModal` y `ChatAgent`).
* **Bloqueo a nivel DOM y Eventos:**
  Combina bloqueo de `overflow: hidden` en el elemento `document.body` junto con intercepción táctil y de rueda (`wheel`, `touchmove`) para anular el scroll fantasma en dispositivos móviles y de escritorio.
