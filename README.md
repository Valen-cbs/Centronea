# Centronea Automotores

Plataforma web oficial y catálogo digital de **Centronea Automotores** (Av. Alvear 599, Resistencia, Chaco, Argentina), concesionaria física de autos usados seleccionados y 0km, propiedad de Miguel Cabás.

La aplicación combina un frontend en **React 19** y **Vite** con funciones serverless en **Vercel** (`api/`), **Neon PostgreSQL**, fotos en **Cloudflare R2** y **CentroAI**, el asesor comercial por chat con dictado.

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
│   ├── autos.ts               # Catálogo público, búsqueda multi-token y paginación
│   ├── autos/[id].ts          # Ficha individual de vehículo y fotos
│   ├── chat.ts                # Orquestación de streaming para CentroAI
│   ├── config.ts              # Cotización USD/ARS y configuración de carrusel
│   ├── login.ts               # Autenticación administrativa con JWT
│   ├── parse-car.ts           # Extracción inteligente de fichas con IA
│   ├── tts.ts                 # Síntesis de voz neural argentina
│   ├── transcribe.ts          # Transcripción de audio a texto
│   ├── upload.ts              # Validación y gestión de fotos en R2
│   ├── sitemap.ts             # Generación dinámica de sitemap XML
│   ├── og-preview.ts          # Metadatos OpenGraph dinámicos para redes y WhatsApp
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
- Usá Node.js 22.18 o posterior para ejecutar los scripts TypeScript directamente. [Soporte nativo en Node.js 22.18](https://nodejs.org/en/blog/release/v22.18.0#type-stripping-is-enabled-by-default)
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

El servidor de desarrollo escucha en `127.0.0.1:5173`. Para compartirlo, usá un túnel autenticado y habilitá únicamente su hostname desde la configuración local de Vite.

### Validación antes de publicar

El control local usa Node.js 22, Bash, Git 2.38 o posterior, Chromium y PostgreSQL 16. Instala Chromium y levanta PostgreSQL en Docker, salvo que se indique una base de pruebas con `TEST_DATABASE_URL`. En un entorno con Chromium de Playwright ya instalado, `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1` reutiliza esa instalación.

```sh
npm run quality         # Auditoría de dependencias, lint, tipos, Vitest y presupuesto de bundle
npm run check:publish   # Instala el lockfile limpio y prueba el commit combinado con main
npm run publish:branch  # Ejecuta el mismo control y sube el commit aprobado a origin
```

GitHub Actions ejecuta el mismo comando de calidad, Chromium y la suite de PostgreSQL. Vercel verifica el esquema y permisos de la base de datos durante el despliegue. `npm run check:production-env` comprueba la configuración del entorno desplegado cuando se cuenta con sus variables.

---

## Contratos y Documentación Técnica

- [Arquitectura Técnica y Requerimientos](docs/arquitectura_y_requerimientos.md): Referencia de contratos de endpoints, caché, infraestructura, ciclo de vida de vehículos, carrusel hero y CentroAI. Las reglas permanentes están en `AGENTS.md`.
- Consultá el índice de realizaciones UML con secuencias actuales, vistas de despliegue, clases, módulos y estados. [Casos de uso y diagramas UML](docs/uml/README.md)
- El diseño de la migración incluye contratos TypeScript, etapas, criterios de paridad y pruebas por recorrido. [Plan de migración a TypeScript](docs/migracion-typescript.md)
- [Guía Maestra y Reglas Permanentes (AGENTS.md)](AGENTS.md): Reglas inviolables de UI, escala real del negocio (20–50 autos), política anti-sobreingeniería y directivas comerciales de CentroAI.
- El esquema de referencia llega a la migración 007. Las migraciones posteriores documentan cotización y revisión atómicas, OCR, propietarios e historial de fotos. [Esquema de referencia](docs/esquema-verificado.sql) · [Migraciones SQL](migrations/)

---

## Infraestructura y Restricciones de Despliegue

- **Vercel Hobby**: Límite estricto de máximo **12 Serverless Functions**. El proyecto opera con 11 endpoints consolidados en `api/`.
- **Neon PostgreSQL**: Plan serverless con suspensión automática tras 5 minutos de inactividad (cuota de 100 horas mensuales). No se utilizan crons agresivos de warmup. El único cron matutino diario se ejecuta a las 07:00 AM ART (`0 10 * * *` UTC) en `GET /api/autos?action=maintenance`. Requiere `CRON_SECRET` en el entorno Production de Vercel (mínimo 16 caracteres aleatorios; Vercel lo envía como Bearer). Después de cambiar el cron o la variable, hay que desplegar nuevamente. El mantenimiento elimina únicamente vehículos con más de 30 días en la papelera (`deleted_at`), reintenta la limpieza de fotos en R2 y registra `[maintenance] Papelera depurada` con la cantidad eliminada. El catálogo público sigue usando `/api/autos` con su caché habitual.
- **Cloudflare R2**: Almacenamiento inmutable de fotografías (`Cache-Control: public, max-age=31536000, immutable`), con depuración de archivos huérfanos respaldada por la tabla `media_cleanup_jobs`.

### Validación de persistencia y presupuesto

`npm run test:database` usa exclusivamente `TEST_DATABASE_URL`. En un PostgreSQL de prueba, ejecuta el migrador real en un esquema temporal y prueba las lecturas y escrituras con el rol de aplicación. CI lo ejecuta en PostgreSQL 16 aislado en cada PR.

Para correr `npm run test:browser` localmente, descargá Chromium con `npx playwright install --only-shell chromium`. Playwright arranca el frontend compilado en loopback y simula las respuestas HTTP, las imágenes y el permiso de micrófono. GitHub Actions ejecuta los recorridos en cada PR. [Configuración](playwright.config.ts) · [Recorridos](tests/browser/reliability.pw.ts)

El presupuesto inicial exige como máximo **150 KiB gzip (153.600 bytes)** en el alcance de `check:performance`; se mide por archivo. Incluye el router necesario para bloquear navegación con borradores pendientes. El control también impide cargar anticipadamente galería, chat completo y dependencias pesadas. Este tamaño no acredita LCP ni FPS.

El override de Zod para `@vercel/cli-config` mantiene la misma rama 4 y evita su dependencia fijada en una versión vulnerable. Se puede retirar cuando Vercel publique ese ajuste. Happy DOM y los tipos de React son dependencias de desarrollo.

El trabajo manual de integraciones requiere los secretos de GitHub Actions indicados en el workflow. El chequeo inicial muestra los nombres que faltan. [Workflow](.github/workflows/quality.yml)

### Migraciones

Usá `MIGRATION_DATABASE_URL` con la conexión del propietario del esquema. `npm run migrate` aplica las migraciones pendientes en orden, una por transacción, y registra su checksum.

Si la base se preparó manualmente hasta la migración 014 y carece de registro, ejecutá primero `npm run migrate -- --baseline`. El comando verifica columnas y triggers de esa instalación y registra el historial. Después ejecutá `npm run migrate` para aplicar las migraciones pendientes. Si el esquema quedó en una versión intermedia, revisá primero el estado en una copia de la base. [Permisos del rol de aplicación](docs/security-runtime-role.sql)

Aplicá las migraciones en un paso previo al despliegue con `npm run migrate` y `MIGRATION_DATABASE_URL` del propietario. Vercel comprueba en modo de solo lectura el esquema 016 y los permisos de la 017 utilizando `DATABASE_URL`, que puede usar el rol restringido. La 017 habilita el mantenimiento de recibos sin modificar filas del inventario. Preview requiere su propia conexión de Neon y un esquema actualizado. [Comprobación del esquema](scripts/check-admin-operation-schema.mts)

La migración 018 carga las respuestas de las consultas frecuentes de CentroAI y preserva cualquier personalización existente. [Consultas frecuentes](docs/centroai-modelos.md#consultas-frecuentes)

Las nuevas operaciones administrativas se pueden reenviar durante 30 días. El mantenimiento diario limpia sus recibos tras 37 días. Conserva los recibos históricos sin fecha incorporada en su identificador para seguir reconociendo sus reintentos. El panel conserva borradores fallidos recientes y guarda el avance de las subidas foto por foto.

### OCR de financiación y stock en memoria

Aplicar `npm run migrate` antes de desplegar los cambios de OCR: `010_financing_photo_tracking.sql` agrega la URL de la placa identificada y el progreso del barrido en la outbox existente. Al crear un auto se buscan placas desde la última foto hasta la primera y se detiene al encontrar una. Reordenar conserva el detalle sin encolar trabajo. Las nuevas fotos se revisan primero; quitar una foto normal conserva la placa identificada, mientras que quitar la placa deja el detalle en nulo y busca otra entre las restantes. Los resúmenes históricos sin foto origen se verifican nuevamente cuando cambia el contenido de la galería.

Los resultados negativos se recuerdan por URL inmutable en los trabajos, sin incrementar la revisión pública por cada foto. Los barridos interrumpidos conservan ese progreso. Las rutas existentes de autos permiten 300 segundos y reservan 270 segundos para OCR, que sigue en background mediante `waitUntil`; esto requiere Fluid Compute para ese límite en Hobby. No se agrega otro cron. Referencia: [duración de funciones de Vercel](https://vercel.com/docs/functions/configuring-functions/duration).

La URL pública `/api/autos` conserva CDN/SWR y la primera página de 12 filas, y adjunta el stock completo acotado a 100 en `catalogData`. El navegador persiste ese catálogo y su cotización/versionado juntos en el snapshot v3: búsqueda, estado, tipo, orden y páginas se resuelven localmente. Un CDN del deploy anterior con una página parcial tiene una lectura de compatibilidad acotada. La galería continúa cargando las fotos completas sólo cuando se solicitan.

El panel descarga una vez el inventario privado completo por sesión y vigencia, con fotos. Deriva Publicados, Vendidos y Papelera del mismo conjunto. Si el servidor entrega un conjunto parcial, consulta la sección. La caché privada permanece en RAM y puede alimentar directamente el formulario de edición cuando contiene la ficha vigente y completa. Las lecturas deduplicadas se invalidan al mutar, actualizar explícitamente, volver a la ventana o recibir un cambio desde otra pestaña. Las cachés de consultas vencen a los cinco minutos. El snapshot público conserva la retención de 24 h y se limita a la proyección pública. [Secuencia del inventario privado](docs/uml/svg/uc-04-inventario.svg)
