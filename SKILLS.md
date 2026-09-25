---
name: strict-scope-no-autoscroll
description: Guía maestra y directivas críticas de Centronea. Reglas obligatorias de arquitectura, escala real del catálogo (<100 autos, NUNCA miles; prevención de sobreingeniería), caché multinivel (localStorage snapshot 0ms, Edge SWR 20ms en Vercel, fotos inmutables en Cloudflare R2, Cold Start de Neon DB), límite de 12 serverless functions en Vercel Hobby, reglas estrictas de UI (prohibido scrollIntoView, prohibido placeholders con ejemplos en vehículos, no tocar Footer ni Google Maps), directivas comerciales de CentroAI (Miguel Cabás, Resistencia Chaco) y buenas prácticas de testing.
---

# Guía Maestra de Centronea: Arquitectura, Negocio, Reglas Críticas y Prevención de Sobreingeniería

> **ATENCIÓN PARA TODOS LOS AGENTES (Codex, ChatGPT, Gemini, Claude, etc.):**
> Este documento concentra **TODO el conocimiento operativo, técnico y de negocio de Centronea**, recopilando los errores recurrentes cometidos por modelos de IA que ya fueron corregidos decenas de veces.
> **LEER OBLIGATORIAMENTE antes de proponer cambios, refactorizaciones o modificaciones en el código.**

---

## 1. Escala Real del Negocio vs. La Trampa de la Sobreingeniería ("Big Data / Enterprise Trap")

### La Realidad del Negocio
- **Qué es Centronea:** Una concesionaria física de autos usados seleccionados y 0km ubicada en **Av. Alvear 599, Resistencia, Chaco, Argentina** (Centronea Automotores / propiedad de Miguel Cabás).
- **Aclaración de Identidad:** El dueño y responsable de la concesionaria es **Miguel Cabás** (`miguel.cabas@yahoo.com.ar`). "Centronea" es el **nombre comercial de la empresa**, NO un apellido. Ninguna persona se apellida "Centrone".
- **Volumen real de catálogo:** El inventario activo oscila habitualmente entre **20 y 50 vehículos**, con un techo proyectado que difícilmente superará los **100 autos** en momentos pico.
- **NUNCA tendrá miles de autos.**

### Errores Recurrentes de Agentes / LLMs (Corrección a ChatGPT Codex y otros)
Muchos agentes asumen automáticamente patrones de sitios tipo MercadoLibre o Amazon (con 100.000 productos) y proponen sobreingeniería teórica perjudicial:

1. **PROHIBIDO implementar paginación de servidor hipercompleja o cursores infinitos:**
   - Todo el catálogo de vehículos de Centronea pesa entre **30 y 50 KB comprimido (gzip)**.
   - Filtrar, ordenar y paginar 40 vehículos en memoria en el cliente o mediante una consulta SQL simple en PostgreSQL toma **menos de 1 milisegundo**.
   - No agregar capas de abstracción innecesarias ni endpoints dedicados a contar páginas.

2. **PROHIBIDO introducir virtualización de listas pesada (`react-window`, `tanstack virtual`):**
   - Renderizar 20 o 40 tarjetas DOM con `content-visibility: auto` (ya implementado en CSS) corre a **120 fps fluidos** en cualquier teléfono.
   - Las librerías de virtualización añaden desincronización de scroll, roturas de gestos táctiles en iOS/Safari y complejidad de código sin ningún beneficio medible.

3. **PROHIBIDO micro-optimizar índices SQL complejos para búsquedas:**
   - En una tabla de 50 a 100 filas, un recorrido secuencial (`seq scan`) de PostgreSQL en Neon toma **0.05 milisegundos**.
   - No crear índices compuestos exóticos, árboles B-Tree redundantes o extensiones de trigramas pesadas que sólo añaden mantenimiento.

4. **PROHIBIDO RAG con bases vectoriales o embeddings para stock:**
   - La IA de la agencia (`CentroAI`) recibe el stock activo estructurado en texto o JSON directamente en el prompt/contexto en cada petición (apenas unos pocos miles de tokens). No requiere bases de datos vectoriales (Pinecone, Chroma, etc.) ni embeddings externos.

---

## 2. Arquitectura de Caché y Rendimiento (Por Qué Vuela a 0-20 ms y Qué NO Romper)

Centronea alcanza tiempos de respuesta instantáneos gracias a un **tridente de caché multinivel sincronizado**. Romper esto para buscar "consistencia estricta" destruye la velocidad percibida.

### A. El Tridente de Velocidad Actual
1. **Nivel 1 - Navegador / Cliente (`src/lib/catalogCache.js`):**
   - Almacena un snapshot del catálogo predeterminado en `localStorage` / `sessionStorage` (retención de 24h, `centronea_default_catalog_cache_v3`).
   - Al recargar o navegar, la interfaz se renderiza en **0 milisegundos** sin pantalla en blanco ni spinners lentos, mientras valida en background.
2. **Nivel 2 - Edge CDN con SWR (`vercel.json` y `api/autos.js`):**
   - Nodo de Edge en San Pablo, Brasil (`gru1`), cercano a Argentina.
   - Cabeceras RFC 9111: `public, max-age=0, s-maxage=120, stale-while-revalidate=86400`.
   - Si la caché expiró (después de 2 minutos), Vercel entrega la respuesta en caché en **~20 milisegundos** al usuario y refresca los datos desde la base de datos en segundo plano.
3. **Nivel 3 - Almacenamiento Inmutable (`Cloudflare R2`):**
   - Las fotos de los autos se sirven con `Cache-Control: public, max-age=31536000, immutable`. Cero costo de transferencia saliente (egress).

### B. El Peligro del Cold Start de Neon DB vs. "Consistencia Estricta"
- **El Cold Start:** En el plan serverless de Neon, el cómputo se suspende tras 5 minutos de inactividad. Despertar la base de datos demora entre **2 y 3 segundos**.
- **La trampa de Codex:** Si se fuerza a que cada visita pública consulte Neon en vivo para tener "consistencia absoluta al segundo", los usuarios sufrirán demoras de 3 segundos en lugar de entrar en 20 ms.
- En una concesionaria donde el stock se actualiza un par de veces por semana, un margen de revalidación en background de **2 a 5 minutos** es la arquitectura óptima.

### C. Límite de Horas de Neon (Cero Crons Agresivos)
- El plan gratuito de Neon cuenta con **100 horas mensuales de cómputo activo**.
- **PROHIBIDO** crear tareas cron que despierten Neon cada 2, 5 o 10 minutos para "mantenerlo caliente". Agotarían la cuota mensual en menos de una semana, tumbando la base de datos en producción.
- El único cron configurado es matutino diario en `vercel.json` (`0 10 * * *` = 07:00 AM ART).

### D. Cuidado Específico en la Caché de Fotos
- En `/api/autos/[id].js`, la lista de fotos no debe configurarse con TTLs desmedidos como 7 días (`s-maxage=604800`).
- Si un auto se edita en el admin y se borran fotos viejas de R2, un TTL de 7 días genera errores 404 de imagen rota en los visitantes. Usar TTLs balanceados con SWR (`s-maxage=300, stale-while-revalidate=86400`).

---

## 3. Restricciones de Infraestructura y Despliegue (Vercel & Neon & R2)

1. **Límite Estricto de Vercel Hobby (12 Funciones Serverless):**
   - El plan Vercel Hobby tiene un límite máximo de **12 Serverless Functions** (`api/*.js`).
   - **PROHIBIDO** crear archivos `.js` nuevos en `api/` para micro-rutas (ej: `api/autos/count.js`, `api/cron/warmup.js`, etc.).
   - Todo nuevo comportamiento debe consolidarse en las rutas dinámicas existentes (ej: `api/autos.js`, `api/autos/[id].js`, `api/config.js`).
2. **Limpieza de Fotos Huérfanas en Cloudflare R2:**
   - Al editar o eliminar autos, las imágenes sustituidas o dadas de baja deben eliminarse de R2.
   - Si la llamada síncrona a R2 falla, el trabajo se encola en la tabla `media_cleanup_jobs` de Neon para reintento automático.
3. **Configuración Dinámica de Almacenamiento (Cloudflare R2):**
   - `R2_BUCKET_NAME` se configura exclusivamente por variable de entorno sin nombres de bucket hardcodeados en el código. Toda la configuración de R2 (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`) se administra centralizadamente en Vercel.

---

## 4. Reglas Permanentes e Inviolables de UI y UX (Históricamente Corregidas)

### Regla 1: PROHIBIDO Placeholders con Ejemplos en Vehículos
- **NUNCA** agregar `placeholder` con ejemplos aclaratorios (como `"Ej: Toyota"`, `"Ej: Corolla"`, `"Ej: 2022"`, `"Ej: 21000"`, `"0 si es nuevo"`, etc.) en ningún formulario de vehículos (`CarFieldsGrid`, `AutoForm`, `AdminAICreator`, formularios de tasación, etc.).
- Los inputs deben ser limpios, sobrios y sin textos explicativos por defecto. El usuario lo ha ordenado expresamente.

### Regla 2: Control Estricto de Alcance (Scope) y Protección del Footer/Mapa
- Modificar **única y exclusivamente** los archivos y componentes que el usuario haya pedido de forma explícita.
- **NUNCA** modificar el Footer (`src/components/Footer.jsx`) ni alterar el iframe del mapa de Google Maps (`EMBED_MAP_URL`), coordenadas o estilos visuales a menos que se solicite con exactitud.

### Regla 3: CERO Auto-Scroll Vertical Involuntario (`scrollIntoView` PROHIBIDO)
- **NUNCA** utilizar `element.scrollIntoView()` en miniaturas, botones, tabs, carruseles de fotos ni elementos internos secundarios.
- `scrollIntoView()` altera el viewport vertical general del usuario (`window.scrollY`), saltando la página hacia abajo (ej: desplazando la vista hacia la descripción del auto sin permiso).
- **Patrón Obligatorio:** En contenedores con desplazamiento horizontal (`overflow-x-auto`), mover **exclusivamente el scroll interno** del propio contenedor:
  ```javascript
  container.scrollTo({
    left: targetLeft,
    behavior: 'smooth',
  });
  ```
- Mantener siempre inmóvil `window.scrollY` durante la navegación de imágenes o pestañas.

### Regla 4: Identidad Visual Sofisticada (No "IA Berreta" / No Diseños Genéricos)
- Centronea tiene una identidad visual sobria y de alta gama (estilo Apple VisionOS / Linear / Vercel: tonos zinc/slate, detalles ámbar/dorados sutiles, microinteracciones elegantes).
- **PROHIBIDO:**
  - Cajas gigantes verde esmeralda brillante (`bg-emerald-50`, bordes chillones, iconos toscos de 40px).
  - Toasts o banners invasivos pegados en la esquina inferior derecha (`bottom-5`), que tapan botones y quedan fuera del campo visual tras pulsar un botón.
- **Sistema de Notificaciones Oficial:**
  - Utilizar el proveedor global `ToastContext` (`useToast()`).
  - Ubicación: **Superior derecha en desktop** (`top-5 right-5`), y **centrado superior en móviles**.
  - Textos concisos, profesionales y humanos:
    - `"Auto cargado correctamente"` (NO frases robóticas largas como `Vehículo "Toyota Corolla" publicado con éxito.`).
    - `"Cambios guardados correctamente"`
    - `"Vehículo eliminado correctamente"`

### Regla 5: Rendimiento Mobile-First y Fluidez a 120 FPS
- Más del **80% de los visitantes** acceden desde teléfonos inteligentes (a través de links de Instagram, Facebook Ads o WhatsApp).
- Utilizar unidades dinámicas `dvh` (`100dvh`, `calc(100dvh - ...)`) en modales y drawers para adaptarse a la aparición/ocultamiento de la barra de direcciones de iOS Safari y Chrome Android.
- Respetar `env(safe-area-inset-top)` y `env(safe-area-inset-bottom)` para no solapar notches o barras de gestos virtuales.
- Botones táctiles con altura mínima accesible (≥ 38px) y clase `touch-manipulation`.
- **NO abusar de `backdrop-blur`:** Aplicar desenfoque de fondo en cada tarjeta individual de una grilla arruina la tasa de refresco en móviles de gama media.

---

## 5. Reglas Comerciales de CentroAI (Asesor Virtual de la Agencia)

- **Identidad:** CentroAI representa digitalmente a Miguel Cabás y a la agencia Centronea en Av. Alvear 599, Resistencia, Chaco. (Recordatorio estricto: el dueño es Miguel Cabás, "Centronea" es el nombre comercial de la concesionaria, no un apellido).
- **Bimonetario (USD / ARS):**
  - Los autos pueden estar publicados en dólares estadounidenses (USD billete) o pesos argentinos (ARS).
  - La cotización de referencia se administra centralizadamente desde `/api/config` (`ConfigContext`). No inventar tipos de cambio arbitrarios.
- **Directivas Comerciales Estrictas:**
  - **NO inventar garantías extendidas:** La agencia no ofrece pólizas de seguro mecánicas mágicas no autorizadas.
  - **NO prometer financiación o tasas fijas directas sin consulta:** La financiación, toma de permutas o consignación se analizan caso por caso en la agencia.
  - El objetivo principal de CentroAI es responder con tono rioplatense educado, profesional y conciso, invitando amablemente a coordinar por WhatsApp o visitar el local.
- **Streaming Ininterrumpido:**
  - La interacción de chat y voz utiliza respuestas streaming (`ai` / `@ai-sdk/google`).
  - **NO interponer validadores síncronos pesados** que bloqueen o retrasen la salida del primer token (Time-to-First-Token).

---

## 6. Arquitectura de Código, Módulos y Pruebas Unitarias

### Principios SOLID / GRASP en el Repositorio
- `src/services/catalogService.js`: Concentra las consultas HTTP y la caché de catálogo.
- `src/hooks/useAutosCatalog.js`: Mantiene el estado React y previene condiciones de carrera (respuestas desordenadas).
- `src/lib/carNormalizer.js`: Fuente única de verdad para normalización de autos, kilometrajes y precios (reemplaza definitivamente al extinto `priceUtils.js`).
- `api/_services/` y `api/_repositories/`: Capa limpia de lógica de negocio y base de datos desacoplada de los handlers HTTP.

### Resiliencia de Hooks en Tests Unitarios
- Al consumir `useToast()` o hooks de contexto en componentes que se someten a pruebas aisladas (ej: `AdminAgent`, `AdminCarousel`), **proveer siempre un fallback seguro** si el componente se renderiza sin su Provider en un test unitario:
  ```javascript
  // Evitar que una prueba unitaria aislada explote sin Provider
  const toast = useContext(ToastContext) || {
    showSuccess: () => {},
    showError: () => {},
    showInfo: () => {},
  };
  ```

### Comandos de Validación Obligatorios
Antes de dar por finalizada cualquier tarea en Centronea:
1. `npm test`: Suite Vitest (verificar que pasen las pruebas).
2. `npm run check:types`: Verificación de tipos TypeScript.
3. `npm run lint`: ESLint con `--max-warnings=0`.
4. `npm run check:performance`: Control de presupuesto de bundle JavaScript.
5. `npm run check:production-env`: Verificación de presencia y consistencia de variables críticas de entorno.
