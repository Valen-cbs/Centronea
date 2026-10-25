# Centronea Automotores

Plataforma web oficial y catálogo digital de **Centronea Automotores** (Av. Alvear 599, Resistencia, Chaco, Argentina), concesionaria física de autos usados seleccionados y 0km, propiedad de Miguel Cabás.

La aplicación combina un frontend de alto rendimiento en **React 19** y **Vite** con funciones serverless en **Vercel** (`api/`), base de datos relacional serverless en **Neon PostgreSQL**, almacenamiento de fotos en **Cloudflare R2** y el asesor virtual comercial **CentroAI** (asistencia por chat en tiempo real y voz neural).

---

## Características Principales

- **Catálogo de Alta Velocidad**: Renderizado instantáneo (0–20 ms) mediante arquitectura de caché de tres niveles (Local Storage SWR, Vercel Edge CDN en São Paulo `gru1` y CDN inmutable en R2).
- **Asesor Comercial CentroAI**:
  - Streaming fluido a 120 FPS asistido por `requestAnimationFrame` sin bloqueos de renderizado.
  - **Contexto Activo de Vehículo (0 ms)**: Detecta en memoria qué auto está visualizando el usuario en `/auto/:id`, permitiendo saludar de forma contextual (*"¿En qué te puedo orientar sobre este Toyota Corolla 2022?"*) y responder de inmediato a consultas como *"¿Qué auto es este?"*, *"¿Cuánto vale?"* o *"¿Tiene detalles?"*.
  - **Sugerencias Rápidas Dinámicas**: Botones de consulta frecuente que se adaptan al vehículo en pantalla (precio, financiación, permuta, visitas y garantía).
  - **Erradicación de Tablas Markdown en Móviles**: Conversión determinística de tablas Markdown a viñetas fluidas adaptadas a pantallas estrechas (320px–420px).
  - **Derivación Contextual a WhatsApp**: Extracción sintética del hilo de conversación para que el mensaje a Miguel Cabás contenga el auto de interés y el usado a permutar de forma ultraconcisa (90 a 130 caracteres).
- **Navegación Fluida con View Transitions API**: Transiciones visuales suaves aceleradas por GPU entre el catálogo y la ficha técnica del vehículo, respetando `prefers-reduced-motion`.
- **Rotación Determinística de Destacados**: Rotación pseudoaleatoria horaria o diaria del carrusel en el cliente basada en semillas temporales, sin requerir funciones serverless ni consultas extra a la base de datos.
- **Papelera de Reciclaje con Retención a 30 Días**: Sistema de soft-delete en dos fases gobernado por triggers en PostgreSQL y encolamiento outbox (`media_cleanup_jobs`) para depuración limpia de imágenes huérfanas en Cloudflare R2.
- **Diseño Full Responsive y Accesible**: Adaptado a cualquier resolución (320px a 4K), zonas seguras dinámicas (`dvh`, `safe-area-inset`), y cero saltos verticales involuntarios (`scrollIntoView` prohibido).

---

## Arquitectura y Estructura del Proyecto

```text
Centronea/
├── api/                       # 11 Serverless Functions en Vercel Node.js 22 (límite Hobby: 12)
│   ├── autos.js               # Catálogo público, búsqueda multi-token y paginación
│   ├── autos/[id].js          # Ficha individual de vehículo y fotos
│   ├── chat.js                # Orquestación de streaming para CentroAI
│   ├── config.js              # Cotización USD/ARS y configuración de carrusel
│   ├── login.js               # Autenticación administrativa con JWT
│   ├── parse-car.js           # Extracción inteligente de fichas con IA
│   ├── tts.js                 # Síntesis de voz neural argentina
│   ├── transcribe.js          # Transcripción de audio a texto
│   ├── upload.js              # Carga y firmado binario seguro de fotos a R2
│   ├── sitemap.js             # Generación dinámica de sitemap XML
│   ├── og-preview.js          # Metadatos OpenGraph dinámicos para redes y WhatsApp
│   ├── _lib/                  # Utilidades compartidas, middleware, db y rateLimiter
│   ├── _repositories/         # Acceso desacoplado a Neon PostgreSQL
│   ├── _schemas/              # Validaciones defensivas de esquemas con Zod
│   └── _services/             # Lógica de negocio (chat, autos, config, storage)
├── src/                       # Frontend React 19 SPA con Vite
│   ├── components/            # Componentes modulares (UI, chat, admin, catálogo)
│   ├── contexts/              # Proveedores de estado global (ToastContext, ConfigContext)
│   ├── hooks/                 # Hooks de ciclo de vida (useChatAgent, useAutosCatalog, useVoiceInput)
│   ├── lib/                   # Librerías cliente (activeCarContext, apiClient, catalogCache, carNormalizer)
│   ├── pages/                 # Vistas principales (Home, CarDetail, Login, AdminPanel)
│   └── services/              # Clientes de servicios de catálogo y streaming
├── docs/                      # Documentación técnica, contratos y rendimiento
├── tests/                     # Pruebas unitarias y de integración con Vitest
└── AGENTS.md                  # Fuente única de verdad técnica, reglas permanentes y guardrails
```

---

## Desarrollo Local y Verificación

### Requisitos
- **Node.js**: Versión 22 o superior.
- **NPM**: 10 o superior (`npm ci` recomendado).

### Instalación y Ejecución
1. Clonar el repositorio y copiar el archivo de variables de entorno:
   ```sh
   cp .env.example .env
   ```
2. Instalar dependencias e iniciar el servidor de desarrollo:
   ```sh
   npm ci
   npm run dev
   ```

### Comandos de Calidad y Validación Obligatoria

Antes de desplegar o dar por finalizada cualquier modificación, se ejecutan las 5 verificaciones de calidad:

```sh
npm test                      # Suite Vitest; verificar el total vigente
npm run check:types           # Verificación de tipos estáticos con TypeScript
npm run lint                  # Control de estilo y calidad con ESLint (--max-warnings=0)
npm run check:performance     # Validación de presupuesto de bundle JavaScript (< 125 kB gzip)
npm run check:production-env  # Auditoría de consistencia de variables de entorno
```

---

## Contratos y Documentación Técnica

- [Arquitectura Técnica y Requerimientos](docs/arquitectura_y_requerimientos.md): Referencia de contratos de endpoints, caché, infraestructura, ciclo de vida de vehículos, carrusel hero y CentroAI. Las reglas permanentes están en `AGENTS.md`.
- [Guía Maestra y Reglas Permanentes (AGENTS.md)](AGENTS.md): Reglas inviolables de UI, escala real del negocio (20–50 autos), política anti-sobreingeniería y directivas comerciales de CentroAI.
- [Esquema de Base de Datos Verificado](docs/esquema-verificado.sql): DDL completo de PostgreSQL en Neon con triggers de soft-delete y outbox.

---

## Infraestructura y Restricciones de Despliegue

- **Vercel Hobby**: Límite estricto de máximo **12 Serverless Functions**. El proyecto opera con 11 endpoints consolidados en `api/`.
- **Neon PostgreSQL**: Plan serverless con suspensión automática tras 5 minutos de inactividad (cuota de 100 horas mensuales). No se utilizan crons agresivos de warmup. El único cron matutino diario se ejecuta a las 07:00 AM ART (`0 10 * * *` UTC) en `GET /api/autos?action=maintenance`. Requiere `CRON_SECRET` en el entorno Production de Vercel (mínimo 16 caracteres aleatorios; Vercel lo envía como Bearer). Después de cambiar el cron o la variable, hay que desplegar nuevamente. El mantenimiento elimina únicamente vehículos con más de 30 días en la papelera (`deleted_at`), reintenta la limpieza de fotos en R2 y registra `[maintenance] Papelera depurada` con la cantidad eliminada. El catálogo público sigue usando `/api/autos` con su caché habitual.
- **Cloudflare R2**: Almacenamiento inmutable de fotografías (`Cache-Control: public, max-age=31536000, immutable`), con depuración de archivos huérfanos respaldada por la tabla `media_cleanup_jobs`.
