---
name: centronea-cache-preservation
description: >-
  Directivas obligatorias y arquitectura de preservación de caché de alto rendimiento en Centronea.
  Usar siempre que se modifique código de consulta de datos, hooks de catálogo (useAutosCatalog,
  useAutoDetail), peticiones HTTP (catalogService, apiClient, App.jsx) o configuraciones de CDN/Vercel/Neon.
---

# Preservación de Caché y Rendimiento de Centronea (0–20 ms)

Centronea opera a velocidades de **0 a 20 milisegundos** gracias a un **tridente de caché multinivel sincronizado**.
Cualquier alteración que intente forzar "consistencia estricta al segundo" rompe el Edge CDN y castiga al usuario con **cold starts de 2 a 3 segundos** de Neon Serverless DB.

---

## 1. El Tridente de Caché (Inviolable)

1. **Nivel 1 - Cliente / Navegador (`src/lib/catalogCache.js`):**
   - Almacena un snapshot del catálogo público en `localStorage` / `sessionStorage` (retención de 24 horas, `centronea_default_catalog_cache_v3`).
   - Al recargar la página o volver a ella, la interfaz se renderiza en **0 ms** sin pantallas en blanco ni spinners de carga, mientras valida en segundo plano con SWR.
2. **Nivel 2 - Edge CDN con SWR (`vercel.json` y `api/autos.js`):**
   - Nodo perimetral Edge en San Pablo, Brasil (`gru1`).
   - Cabeceras RFC 9111: `public, max-age=0, s-maxage=120, stale-while-revalidate=86400`.
   - Vercel responde desde la caché en **~20 ms** y revalida de forma asíncrona contra la base de datos en segundo plano.
3. **Nivel 3 - Almacenamiento Inmutable (`Cloudflare R2`):**
   - Las imágenes de vehículos se sirven con `Cache-Control: public, max-age=31536000, immutable`. Cero costo de egress y entrega perimetral inmediata.

---

## 2. Reglas Estrictas contra la Degradación de Caché

### Regla 1: PROHIBIDO Cache-Busting con Query Params (`?v=`, `?t=`) en Rutas Públicas
- **NUNCA** agregar parámetros dinámicos de versión, timestamps o hashes (`?v=123`, `?t=Date.now()`, etc.) a las peticiones del catálogo público (`/api/autos`) ni al detalle público (`/api/autos/:id`).
- Vercel Edge y los CDNs indexan por la URL completa incluyendo el query string. Agregar un `?v=` nuevo convierte cada petición en un **100% Cache Miss**, obligando a despertar la base de datos Neon en frío (demora de 2 a 3 segundos).
- Las consultas públicas deben ser limpias: `/api/autos` y `/api/autos/:id`.

### Regla 2: PROHIBIDO Peticiones Dobles o Race Conditions en Arranque
- Al montar la aplicación (`App.jsx` y `useAutosCatalog`), la consulta base es idéntica (`/api/autos`).
- `apiClient.js` deduplica peticiones GET idénticas en vuelo. No alterar los parámetros entre el prefetch de `App.jsx` y el hook de la portada para evitar que una petición cancele o duplique a la otra.
- No condicionar las URLs del catálogo público a respuestas asíncronas de `/api/config`.

### Regla 3: Protección del Snapshot de Cliente
- `readCatalogSnapshot()` no debe invalidarse prematuramente en el primer render de un visitante si hay datos válidos dentro del tiempo de expiración (24h).
- La limpieza explícita de caché (`clearCatalogSnapshot()`, `clearAutoDetailCache()`) está reservada **única y exclusivamente** a las mutaciones administrativas (`carService.js`: `saveCar`, `deleteCar`, `restoreCar`, `emptyTrashCars`).

### Regla 4: Respetar Límites de Cómputo de Neon (100h/mes)
- En una concesionaria donde el stock se modifica pocas veces por semana, una ventana de revalidación perimetral de 2 minutos es óptima.
- PROHIBIDO crear crons de "warmup" agresivos que despierten la base de datos cada pocos minutos.

---

## 3. Checklist Obligatorio de Validación

Antes de dar por concluido cualquier cambio en la capa de datos o red:
1. `npm test`: Verificar que la suite de pruebas unitarias pase completa.
2. `npm run check:performance`: Asegurar que el bundle inicial permanezca optimizado.
3. Verificar en la pestaña Network que la llamada inicial a `/api/autos` sea una única petición limpia sin parámetros `v`.
