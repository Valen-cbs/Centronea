# Guía Maestra y Reglas Permanentes de Centronea (AGENTS.md)

> **ATENCIÓN PARA TODOS LOS AGENTES DE IA (Google Gemini, OpenAI Codex, GitHub Copilot, Cursor, Claude):**
> Este documento unificado es la **fuente única de verdad** técnica, arquitectónica y de negocio de Centronea.
> Concentra todo el conocimiento operativo y las directivas obligatorias corregidas tras iteraciones reales.
> **LEER OBLIGATORIAMENTE antes de proponer cambios, refactorizaciones o tocar código.**

---

## 1. Reglas Permanentes e Inviolables de UI y Código

### Regla permanente de configuración
- Usar la fuente de configuración o de datos existente para todo valor que pueda variar por entorno o por decisión de negocio. Se prohíbe fijar en el código dominios actuales o anteriores, URLs de servicios, buckets, identificadores de despliegue, credenciales y valores de negocio configurables, incluso como fallback. Leer la habilidad [Configuración sin hardcodeo](.agents/skills/centronea-no-hardcoding/SKILL.md) al escribir o revisar código.

### Regla 1: PROHIBIDO Placeholders con Ejemplos en Vehículos
- **NUNCA** agregar `placeholder` con ejemplos aclaratorios (como `"Ej: Toyota"`, `"Ej: Corolla"`, `"Ej: 2022"`, `"Ej: 21000"`, `"0 si es nuevo"`, etc.) en ningún formulario de vehículos (`CarFieldsGrid`, `AutoForm`, `AdminAICreator`, formularios de tasación, etc.).
- Los inputs deben ser limpios, sobrios y sin textos explicativos por defecto. El usuario lo ha ordenado expresamente.

### Regla 2: Control Estricto de Alcance (Scope) y Protección del Footer/Mapa
- Modificar **única y exclusivamente** los archivos y componentes que el usuario haya solicitado explícitamente tocar.
- **NUNCA** modificar el Footer (`src/components/Footer.jsx`) ni alterar el iframe del mapa de Google Maps (`EMBED_MAP_URL`), coordenadas o estilos visuales a menos que se pida expresamente.
- Ante cualquier refactorización o mejora, limitarse exclusivamente a los archivos y objetivos solicitados.

### Regla 3: CERO Auto-Scroll Vertical Involuntario (`scrollIntoView` PROHIBIDO)
- **NUNCA** utilizar `element.scrollIntoView()` en elementos o miniaturas internas que provoquen desplazamientos verticales de la ventana o del viewport general del usuario (`window.scrollY`) sin que haya sido una acción explícita de navegación hacia esa sección.
- `scrollIntoView()` altera el viewport vertical general del usuario, haciendo saltar la pantalla involuntariamente (ej. desplazando la vista hacia la descripción del auto sin permiso).
- **Patrón Obligatorio:** Cualquier carrusel o tira de fotos deslizable DEBE mover única y exclusivamente su propio contenedor interno mediante desplazamiento horizontal:
  ```javascript
  container.scrollTo({
    left: targetLeft,
    behavior: 'smooth',
  });
  ```
- Mantener siempre 100% inmóvil la pantalla vertical (`window.scrollY`) durante la navegación de imágenes, pestañas o filtros.

### Regla 4: OBLIGATORIO DISEÑO FULL RESPONSIVE EN MOBILE Y DESKTOP (TODO DEBE SER FULL RESPONSIVE Y VERSE BIEN)
- **Directiva Absoluta:** Más del 80% de los usuarios acceden desde teléfonos móviles con pantallas estrechas (320px a 420px de ancho). **TODO componente, control, barra, botón y modal DEBE ser full responsive y verse impecable en cualquier resolución**.
- **PROHIBIDO recortar o deformar controles:**
  - NUNCA recortar botones, números de paginación o tarjetas mediante `overflow-hidden` rígidos o anchos no garantizados.
  - Asegurar que filas de botones entren holgadamente en 320px de ancho (usar tokens adaptativos como `h-8.5 sm:h-10`, `px-2.5 xs:px-3 sm:px-4`, `text-xs sm:text-sm`, `min-w-[34px] sm:min-w-[40px]`).
  - Usar `shrink-0` conscientemente para evitar que flexbox comprima controles táctiles.
  - Usar `flex-col sm:flex-row` y `text-center sm:text-left` para que los bloques fluyan armónicamente en vertical en móviles y en horizontal en tablets y computadoras de escritorio.

### Regla 5: Arquitectura y Lógica de Negocio Intocable del Carrusel Hero (4 Ciclos, Exclusión Mutua y Horarios)
- **4 Ciclos Estrictos (0, 1, 2, 3) con hasta 5 autos cada uno:**
  - El carrusel de portada (Hero Carousel) rota en 4 franjas horarias configurables (por defecto cada 6 horas: 00-06 Madrugada, 06-12 Mañana, 12-18 Tarde, 18-24 Noche).
  - Cada ciclo debe contar con hasta 5 autos sin deformar la presentación de portada.
- **Regla Absoluta de Exclusión Mutua (CERO DUPLICADOS ENTRE CICLOS):**
  - **UN AUTO NO PUEDE ESTAR EN MÁS DE UN CICLO**. Si un auto está asignado al Ciclo 0, NUNCA puede aparecer en el Ciclo 1, 2 o 3 (ni por selección manual ni por autocompletado por precio descendente).
  - Al completar automáticamente los cupos restantes de cualquier ciclo, se deben tomar exclusivamente autos del catálogo que NO hayan sido utilizados en ningún ciclo previo (`usedCarIds`).
- **Preferencia Horaria del Ciclo 0:**
  - El Ciclo 0 (selección de autos destacados de Miguel Cabás) rota de preferencia entre **Mañana (06-12), Tarde (12-18) y Noche (18-24)**; **NUNCA debe reproducirse por la Madrugada (00-06)**.
  - La madrugada está reservada para los ciclos automáticos / secundarios (Ciclo 3).
- **Suficiencia de Catálogo en `useHeroCarousel`:**
  - Para alimentar 4 ciclos de 5 autos sin duplicados se necesitan al menos 20 vehículos únicos.
  - `useHeroCarousel` debe inicializarse con el catálogo completo disponible o leer de `readCatalogSnapshot()` y solicitar al menos `pageSize: 30` (nunca limitar a 6 o 12 autos), previniendo que ciclos secundarios queden vacíos y activen salvaguardas de contingencia indeseadas.
- **PROHIBIDO:**
  - Eliminar o simplificar la administración de los 4 ciclos en `AdminCarousel.jsx` o en sus pestañas (`CarouselSelectionTab`, etc.).
  - Romper la exclusión mutua de vehículos entre ciclos.
  - Forzar que el Ciclo 0 se reproduzca en la madrugada.

---

## 2. Escala Real del Negocio vs. La Trampa de la Sobreingeniería ("Big Data / Enterprise Trap")

### La Realidad del Negocio
- **Qué es Centronea:** Una concesionaria física de autos usados seleccionados y 0km ubicada en **Av. Alvear 599, Resistencia, Chaco, Argentina** (Centronea Automotores / propiedad de Miguel Cabás).
- **Aclaración de Identidad:** El dueño y responsable de la concesionaria es **Miguel Cabás** (`miguel.cabas@yahoo.com.ar`). "Centronea" es el **nombre comercial de la empresa**, NO un apellido. Ninguna persona se apellida "Centrone".
- **Volumen real de catálogo:** El inventario activo oscila habitualmente entre **20 y 50 vehículos**, con un techo proyectado que difícilmente superará los **100 autos** en momentos pico.
- **NUNCA tendrá miles de autos.**

### Errores Recurrentes de Agentes / LLMs
Muchos modelos de IA asumen automáticamente patrones de plataformas masivas (MercadoLibre o Amazon con 100.000 productos) y proponen sobreingeniería teórica perjudicial:

1. **PROHIBIDO implementar paginación de servidor hipercompleja o cursores infinitos:**
   - Todo el catálogo de vehículos de Centronea pesa entre **30 y 50 KB comprimido (gzip)**.
   - Filtrar, ordenar y paginar 40 vehículos en memoria en el cliente o mediante una consulta SQL simple en PostgreSQL toma **menos de 1 milisegundo**.
   - No agregar capas de abstracción innecesarias ni endpoints dedicados a contar páginas.

2. **PROHIBIDO introducir virtualización de listas pesada (`react-window`, `tanstack virtual`):**
   - Renderizar 20 o 40 tarjetas DOM con `content-visibility: auto` (ya implementado en CSS) corre a **120 fps fluidos** en cualquier teléfono móvil.
   - Las librerías de virtualización añaden desincronización de scroll, roturas de gestos táctiles en iOS/Safari y complejidad de código sin ningún beneficio medible.

3. **PROHIBIDO micro-optimizar índices SQL complejos para búsquedas:**
   - En una tabla de 50 a 100 filas, un recorrido secuencial (`seq scan`) de PostgreSQL en Neon toma **0.05 milisegundos**.
   - No crear índices compuestos exóticos, árboles B-Tree redundantes o extensiones de trigramas pesadas que sólo añaden mantenimiento.

4. **PROHIBIDO RAG con bases vectoriales o embeddings para stock:**
   - La IA de la agencia (`CentroAI`) recibe el stock activo estructurado en texto o JSON directamente en el prompt/contexto en cada petición (apenas unos pocos miles de tokens). No requiere bases de datos vectoriales (Pinecone, Chroma, etc.) ni embeddings externos.

---

## 3. Arquitectura de Caché y Rendimiento (Por Qué Vuela a 0-20 ms y Qué NO Romper)

Centronea alcanza tiempos de respuesta instantáneos gracias a un **tridente de caché multinivel sincronizado**. Romper esto para buscar "consistencia estricta" destruye la velocidad percibida.

### A. El Tridente de Velocidad Actual
1. **Nivel 1 - Navegador / Cliente (`src/lib/catalogCache.js`):**
   - Almacena un snapshot del catálogo predeterminado en `localStorage` / `sessionStorage` (retención de 24h, `centronea_default_catalog_cache_v3`).
   - Al recargar o navegar, la interfaz se renderiza en **0 milisegundos** sin pantalla en blanco ni spinners lentos, mientras valida en background.
2. **Nivel 2 - Edge CDN con SWR (`vercel.ts` y `api/autos.js`):**
   - Nodo de Edge en San Pablo, Brasil (`gru1`), cercano a Argentina.
   - Cabeceras RFC 9111: `public, max-age=0, s-maxage=120, stale-while-revalidate=86400`.
   - Si la caché expiró (después de 2 minutos), Vercel entrega la respuesta en caché en **~20 milisegundos** al usuario y refresca los datos desde la base de datos en segundo plano.
3. **Nivel 3 - Almacenamiento Inmutable (`Cloudflare R2`):**
   - Las fotos de los autos se sirven con `Cache-Control: public, max-age=31536000, immutable`. Cero costo de transferencia saliente (egress).

### B. El Peligro del Cold Start de Neon DB vs. "Consistencia Estricta"
- **El Cold Start:** En el plan serverless de Neon, el cómputo se suspende tras 5 minutos de inactividad. Despertar la base de datos demora entre **2 y 3 segundos**.
- **La trampa de los LLMs:** Si se fuerza a que cada visita pública consulte Neon en vivo para tener "consistencia absoluta al segundo", los usuarios sufrirán demoras de 3 segundos en lugar de entrar en 20 ms.
- En una concesionaria donde el stock se actualiza un par de veces por semana, un margen de revalidación en background de **2 a 5 minutos** es la arquitectura óptima.

### C. Límite de Horas de Neon (Cero Crons Agresivos)
- El plan gratuito de Neon cuenta con **100 horas mensuales de cómputo activo**.
- **PROHIBIDO** crear tareas cron que despierten Neon cada 2, 5 o 10 minutos para "mantenerlo caliente". Agotarían la cuota mensual en menos de una semana, tumbando la base de datos en producción.
- El único cron configurado es matutino diario en `vercel.ts` (`0 10 * * *` = 07:00 AM ART) sobre `/api/autos`.

### D. Cuidado Específico en la Caché de Fotos
- En `/api/autos/[id].js`, la lista de fotos no debe configurarse con TTLs desmedidos como 7 días (`s-maxage=604800`).
- Si un auto se edita en el admin y se borran fotos viejas de R2, un TTL de 7 días genera errores 404 de imagen rota en los visitantes. Usar TTLs balanceados con SWR (`s-maxage=300, stale-while-revalidate=86400`).

### E. PROHIBIDO Cache-Busting con Query Params (`?v=`, timestamps) en Rutas Públicas
- **NUNCA** inyectar parámetros de versión (`?v=`, `?t=`, timestamps) en llamadas públicas a `/api/autos` o `/api/autos/:id` para "forzar datos frescos".
- Vercel Edge Cache indexa por URL completa. Inyectar `?v=` destruye la tasa de aciertos de caché (Cache Hit Ratio), derivando cada visita a la función serverless y despertando la base de datos Neon en frío (**2 a 3 segundos de espera innecesaria**).
- La URL pública debe ser siempre limpia (`/api/autos`). El Edge CDN con SWR refresca en background automáticamente.
- Las mutaciones administrativas ya limpian el caché de cliente local mediante `carService.js`.


---

## 4. Restricciones de Infraestructura y Despliegue (Vercel & Neon & R2)

1. **Límite Estricto de Vercel Hobby (12 Funciones Serverless):**
   - El plan Vercel Hobby tiene un límite máximo de **12 Serverless Functions** (`api/*.js`).
   - **PROHIBIDO** crear archivos `.js` nuevos en `api/` para micro-rutas (ej: `api/autos/count.js`, `api/cron/warmup.js`, etc.).
   - Todo nuevo comportamiento debe consolidarse en las rutas dinámicas existentes (ej: `api/autos.js`, `api/autos/[id].js`, `api/config.js`). Actualmente el proyecto cuenta con 11 funciones.
2. **Configuración Dinámica de Almacenamiento (Cloudflare R2):**
   - `R2_BUCKET_NAME` se configura exclusivamente por variable de entorno sin nombres de bucket hardcodeados en el código. Toda la configuración de R2 (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`) se administra centralizadamente en Vercel.
3. **Limpieza de Fotos Huérfanas en Cloudflare R2:**
   - Al editar o eliminar autos, las imágenes sustituidas o dadas de baja deben eliminarse de R2.
   - Si la llamada síncrona a R2 falla, el trabajo se encola en la tabla outbox `media_cleanup_jobs` de Neon para reintento automático.

---

## 5. Identidad Visual Sofisticada y Fluidez a 120 FPS

- Centronea tiene una identidad visual sobria y de alta gama (estilo Apple VisionOS / Linear / Vercel: tonos zinc/slate, detalles ámbar/dorados sutiles, microinteracciones elegantes).
- **PROHIBIDO:**
  - Cajas gigantes verde esmeralda brillante (`bg-emerald-50`, bordes chillones, iconos toscos de 40px).
  - Toasts o banners invasivos pegados en la esquina inferior derecha (`bottom-5`), que tapan botones y quedan fuera del campo visual tras pulsar un botón.
- **Sistema de Notificaciones Oficial:**
  - Utilizar el proveedor global `ToastContext` (`useToast()`).
  - Ubicación: **Superior derecha en desktop** (`top-5 right-5`), y **centrado superior en móviles**.
  - Textos concisos, profesionales y humanos: `"Auto cargado correctamente"`, `"Cambios guardados correctamente"`, `"Vehículo eliminado correctamente"`.
- **Rendimiento Mobile-First y Zonas Seguras:**
  - Más del **80% de los visitantes** acceden desde teléfonos móviles.
  - Utilizar unidades dinámicas `dvh` (`100dvh`, `calc(100dvh - ...)`) en modales y drawers.
  - Respetar `env(safe-area-inset-top)` y `env(safe-area-inset-bottom)`.
  - Botones táctiles con altura mínima accesible (≥ 38px) y clase `touch-manipulation`.
  - **NO abusar de `backdrop-blur`:** Aplicar desenfoque de fondo en cada tarjeta individual de una grilla arruina la tasa de refresco en móviles de gama media.

---

## 6. Reglas Comerciales de CentroAI (Asesor Virtual de la Agencia)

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

## 7. Arquitectura de Código, Módulos y Pruebas Unitarias

### Principios SOLID / GRASP en el Repositorio
- Aplicar los cinco principios SOLID al diseñar, modificar, revisar y corregir código. Leer la habilidad [SOLID y patrones de diseño](.agents/skills/centronea-solid-patterns/SKILL.md). Revisar en especial la dirección de las dependencias, los contratos que comparten los consumidores y los puntos de extensión. Reutilizar los patrones del proyecto según el problema que resuelven.
- `src/services/catalogService.js`: Concentra las consultas HTTP y la caché de catálogo.
- `src/hooks/useAutosCatalog.js`: Mantiene el estado React y previene condiciones de carrera (respuestas desordenadas).
- `src/lib/carNormalizer.js`: Fuente única de verdad para normalización de autos, kilometrajes y precios (reemplaza definitivamente al extinto `priceUtils.js`).
- `src/lib/activeCarContext.js`: Detección síncrona en 0ms y memoria del contexto del vehículo visualizado por el usuario en `/auto/:id`.
- `src/lib/chatMarkdownCleaner.js`: Sanitizador determinístico mobile-first que convierte tablas Markdown en viñetas fluidas.
- `src/lib/chatContextExtractor.js`: Extracción y síntesis concisa (90-130 caracteres) de intenciones (permuta, cuotas, visita) para el contacto directo de WhatsApp con Miguel Cabás.
- `src/lib/carouselRotation.js`: Rotación pseudoaleatoria determinística del carrusel de destacados basada en semillas temporales en memoria (0 consultas serverless).
- `api/_services/` y `api/_repositories/`: Capa limpia de lógica de negocio y base de datos desacoplada de los handlers HTTP.

### Resiliencia de Hooks en Tests Unitarios
- Al consumir `useToast()` o hooks de contexto en componentes que se someten a pruebas aisladas (ej: `AdminAgent`, `AdminCarousel`), **proveer siempre un fallback seguro** si el componente se renderiza sin su Provider en un test unitario:
  ```javascript
  const toast = useContext(ToastContext) || {
    showSuccess: () => {},
    showError: () => {},
    showInfo: () => {},
  };
  ```

### Validación antes de publicar

- Usá la versión de Node.js de `.node-version` y confirmá los cambios en git localmente. Antes de subir una rama para un PR, ejecutá `npm run publish:branch`. El comando instala el lockfile en una copia temporal, prueba el commit combinado con el `main` actual y sube el commit de la rama cuando terminan todos los controles. `npm run check:publish` ejecuta los mismos controles localmente.
- `npm run quality` es el mismo comando que ejecuta GitHub Actions. Incluye auditoría de dependencias, tipos, lint, Vitest y presupuesto de bundle. El control de publicación ejecuta también Chromium y PostgreSQL 16. Usa una base de prueba descartable en Docker o la conexión explícita `TEST_DATABASE_URL`.
- Hacé las iteraciones y correcciones localmente. Si ya existe un PR para el trabajo, actualizá su rama cuando pase el control. Después de publicar, verificá el estado de GitHub Actions y Vercel para ese commit y diagnosticá cualquier fallo desde el paso que lo produjo.
- Si cambia `vercel.ts`, verificá que las listas `images.sizes` e `images.qualities` sean literales numéricos en ese archivo. Vercel las valida antes de resolver importaciones. Las pruebas contrastan esos valores con el contrato de miniaturas.
- `npm run check:production-env` corresponde a un entorno con configuración real de despliegue. El build de Vercel verifica el esquema y permisos de PostgreSQL en modo de solo lectura. Un entorno de pruebas puede usar credenciales ficticias.
