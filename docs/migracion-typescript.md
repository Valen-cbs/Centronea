# Plan de migración de Centronea a TypeScript

Base relevada en `d4b0e2c` el 18 de noviembre de 2026. El diseño original y el plan de cierre comparten las mismas [realizaciones UML](uml/README.md) para verificar la paridad funcional.

Los primeros tramos se desarrollaron en una rama aislada. El cierre de pruebas y herramientas se completó en el directorio de trabajo de `main`. La migración conserva las fronteras HTTP, el esquema SQL, las rutas de usuario y el comportamiento de las cachés.

## Estado de la migración

| Medida | Avance |
| --- | --- |
| Archivos originales de aplicación, API y scripts | 207/207 en TypeScript (100 %) |
| Archivos JS/TS del repositorio, incluidas pruebas y herramientas | 399/399 en TypeScript (100 %) |
| Suite y helpers de prueba | 149/149 en `.ts` o `.tsx` (100 %) |
| Suite y helpers aprobados con `strict`, incluido PostgreSQL y Playwright | 149/149 (100 %) |

El conteo usa extensiones de los archivos fuente del repositorio. Excluye dependencias, artefactos de compilación y datos. Se migraron 142 archivos JavaScript de pruebas y sus helpers con paridad de casos. Vitest, Vite, Tailwind, ESLint y PostCSS usan configuración TypeScript. `jiti` es una dependencia de desarrollo para cargar las configuraciones de ESLint y PostCSS. La compilación de CSS, ESLint y el presupuesto inicial del bundle se verifican con Node 22.

Para alta y edición, Playwright verifica que una pausa no interrumpa la grabación, la revisión del texto y la confirmación previa al borrador de ficha. Las pruebas del hook verifican que al llegar al límite se conserve el tramo para transcripción manual o descarte. [Pruebas de navegador](../tests/browser/reliability.pw.ts) · [Pruebas del hook](../tests/hooks/adminRecording.test.tsx)

`npm run check:types` verifica todas las pruebas y sus auxiliares con `strict`. Los mocks HTTP se conectan a las mismas rutas, las fixtures de vehículos siguen el contrato de la vista y las promesas diferidas tienen el tipo del resultado que simulan. Las pruebas que ejercen datos inválidos conservan su cobertura en tiempo de ejecución. [Configuración de pruebas](../tsconfig.tests.json)

El servidor y la SPA se organizan como módulos dentro del despliegue existente. Los puntos de entrada de Vercel componen los adaptadores, y los módulos de aplicación dependen de puertos propios. Las integraciones y los datos provistos por cada actor se comprueban en sus fronteras. [Despliegue actual](uml/svg/despliegue-actual.svg) · [Dependencias propuestas](uml/svg/modulos-propuestos.svg)

## Distribución de responsabilidades

| Frontera | Diseño propuesto | Invariante verificable |
| --- | --- | --- |
| Catálogo público | `PublicCatalogReader`, `PublicSnapshotStore` y política de selección. Lectura síncrona `peek` y lectura de red `read`. | Primer render desde snapshot v3, URL canónica, deduplicación con el prefetch y cotización/revisión del mismo stock. |
| Inventario privado | `AdminInventoryReader` con ámbito de sesión. Las secciones derivan del inventario completo. La ficha exige fotos e historial suficientes y usa la revisión más reciente. | Una descarga por vigencia y sesión en el recorrido normal. Fallback por sección si el conjunto es parcial. Ninguna fila privada se escribe en el snapshot público. |
| Foto y propietario | Comandos específicos a partir de los esquemas presentes. El puerto SQL conserva las condiciones sobre la foto original y propietario sin asignar. | Un solo cambio válido vence en concurrencia. 409 para el conflicto correspondiente y 404 si la fila desapareció. |
| Efectos de escritura | `MutationEffects` centraliza la matriz de invalidación y notificación. Cada efecto conoce su ámbito. | Confirmar SQL antes de efectos. La versión auxiliar puede ser `null`. La cotización actualiza consultas y conserva fotos. |
| Compresión y subida | Protocolo worker tipado. Política pura de tamaños y calidad reutilizada por worker y Canvas. Adaptador HTTP y caso de uso de depósito separados. | Identificador de mensaje, una imagen procesada por vez en el worker, hasta tres subidas en paralelo y fallback compatible. |
| Servicios externos | Puertos por capacidad para chat, borrador, visión, transcripción, síntesis, métricas, Neon y R2. Adaptadores reciben configuración al componerse. | Se mantienen plazos, señales, prioridades y semántica de fallos de cada recorrido. |
| Preparación de páginas | `AdminPagePreparation` consumido por los controles. El registro de imports diferidos vive en composición. | Preparar código por intención o durante tiempo ocioso. Las acciones de precarga de código quedan separadas de la carga de datos. |

Los puertos y adaptadores aplican DIP e ISP donde un proveedor cambia independientemente. Strategy representa motores de transcripción y compresores sustituibles, y Decorator puede agregar caché a lecturas sin modificar sus reglas de negocio. Observer modela las señales del navegador. La outbox de PostgreSQL conserva el trabajo durable y `waitUntil` permite continuarlo dentro de la vida de la función. Los servicios pueden implementarse como funciones y objetos. [Vistas UML de módulos y clases](uml/README.md) · [Ciclo de vida de funciones en Vercel](https://vercel.com/docs/functions/functions-api-reference)

En GRASP, el handler actúa como Controller y delega la coordinación al caso de uso. El repositorio que tiene acceso a la foto vigente es el Information Expert para confirmar el reemplazo en SQL. Los adaptadores son una Pure Fabrication que concentra los detalles de SDK y protege a los casos de uso de sus cambios. Las secuencias propuestas permiten revisar esas asignaciones. [Catálogo](uml/svg/propuesta-uc-01.svg) · [Inventario](uml/svg/propuesta-uc-04.svg) · [Recorte](uml/svg/propuesta-uc-06.svg) · [CentroAI](uml/svg/propuesta-uc-11.svg)

La conexión Neon queda en un adaptador del servidor con `DATABASE_URL` privada, TLS y SQL parametrizado. El rol de ejecución se verifica por separado del rol de migraciones. La revisión de permisos debe incluir los triggers y outboxes que usa el servidor. Las credenciales y las pruebas SQL quedan en entornos separados. [Propuesta operativa de rol de runtime](security-runtime-role.sql)

### Tipos del dominio y del transporte

Derivar el cuerpo recibido y el comando validado con `z.input` y `z.output`. Mantener representaciones separadas de formulario, fila SQL, proyección pública y ficha privada. La lista positiva de campos públicos sigue siendo una operación en tiempo de ejecución. Reservar `unknown` para datos de red, storage y proveedores hasta validarlos. [Inferencia y validación en Zod](https://zod.dev/basics)

```ts
import type { z } from 'zod';
import type { autoPhotoUpdateSchema, autoOwnerAssignmentSchema } from './autoSchemas';

type ReplacePhotoBody = z.input<typeof autoPhotoUpdateSchema>;
type ReplacePhotoCommand = z.output<typeof autoPhotoUpdateSchema>;
type AssignOwnerCommand = z.output<typeof autoOwnerAssignmentSchema>;

declare const catalogVersion: unique symbol;
declare const vehicleRevision: unique symbol;
type CatalogVersion = string & { readonly [catalogVersion]: true };
type VehicleRevision = string & { readonly [vehicleRevision]: true };

type WriteOutcome<Receipt> =
  | { state: 'committed'; receipt: Receipt }
  | { state: 'rejected'; failure: { status: number; message: string } }
  | { state: 'unknown'; failure: { message: string } };

type CompressionReply =
  | { id: number; image: Blob; thumbnail: Blob; error?: never }
  | { id: number; error: string; image?: never; thumbnail?: never };

interface ChatCompletionPort {
  open(request: ChatRequest, signal: AbortSignal): Promise<AsyncIterable<string>>;
}
```

Los ejemplos son contratos de diseño. Las marcas se construyen al validar el valor recibido. El identificador de sesión se usa en RAM y el servidor sigue autenticando las operaciones privadas. Los resultados internos pueden llevar discriminantes sin ampliar el JSON público, las cabeceras ni la estructura del snapshot persistido. [Uniones discriminadas de TypeScript](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)

### Decisiones por resolver fuera del cambio de tipos

| Decisión | Comportamiento observado | Criterio para evaluarla |
| --- | --- | --- |
| Cancelación de transcripción | El navegador puede cancelar su fetch o vencer a los 8 s. La ruta actual no propaga el cierre al proveedor. Un timeout interno del cliente se convierte en texto vacío. | Caracterizar la experiencia actual. Si se decide cambiarla, probar timeout, silencio, cancelación y el presupuesto del proveedor. |
| Cachés compartidas por contrato | Las cachés actuales tienen ámbitos, TTL, generaciones y costos distintos. | Reutilizar reloj, comparación y deduplicación si sus pruebas coinciden. Mantener políticas por caso. |
| CentroAI LIVE | La interfaz y sus orquestadores se retiraron. Se mantienen el dictado de búsqueda/chat/admin, la transcripción y la ruta TTS. | La trazabilidad parte de los casos UC-11, UC-12, UC-13 y UC-17. |

## Orden de implementación

### Primer tramo en `migration/typescript`

El puerto entre la SPA y el Web Worker usa tipos compartidos para la solicitud y la respuesta de compresión. La política de dimensiones, peso objetivo y calidad se aplica tanto en el worker como en Canvas. El worker procesa un archivo por vez. La cola de subida libera cada uno de los tres turnos al confirmar su foto. Recibe las funciones de preparación, transporte y compensación, y publica el avance independientemente de la interfaz. [Realización SI-01](uml/svg/si-01-subir-fotos.svg) · [Cola de subida](../src/services/photoUploadQueue.ts) · [Protocolo TypeScript](../src/lib/imageCompressionProtocol.ts)

El primer tramo agregó verificaciones estrictas de navegador y worker a `npm run check:types`. Las guardas de arquitectura incluyen TS y TSX. El tramo de API agregó la configuración estricta de Node y la integración de ESLint para TypeScript.

### Segundo tramo en `migration/typescript`

Los comandos de recorte y asignación viven en un módulo TypeScript y siguen accesibles mediante `carService.ts`. El cliente usa los tipos de entrada de Zod y los servicios y repositorios reciben los tipos de salida después de validar. El cliente HTTP existente entrega los recibos tipados y el servidor sigue validando los cuerpos. Una versión auxiliar nula permite confirmar la operación y publicar la invalidación. El recorte intenta compensar ante un 4xx y conserva la imagen subida cuando falta confirmación del commit. [Contratos compartidos](../shared/vehicleCommands.ts) · [Comandos del navegador](../src/services/vehicleCommands.ts) · [UC-06](uml/svg/uc-06-recorte.svg) · [UC-07](uml/svg/uc-07-propietario.svg)

### Lecturas y cachés en TypeScript

La fachada de catálogo delega en tres módulos. El público conserva la URL canónica y el snapshot v3. El privado conserva una entrada en RAM por sesión y vuelve a comprobar la sesión después de la consulta de respaldo por sección. Las fotos mantienen sus propias promesas, vigencia y revisión de la unidad. Los hooks conservan sus puntos de entrada y tipan las filas, filtros y estados de consulta. [Fachada](../src/services/catalogService.ts) · [Contratos de catálogo](../src/types/catalog.ts) · [UC-01](uml/svg/uc-01-catalogo.svg) · [UC-02](uml/svg/uc-02-ficha.svg) · [UC-04](uml/svg/uc-04-inventario.svg)

El cálculo de avance cuenta los archivos originales `.js`, `.jsx` y `.mjs` de `src/`, `api/`, `shared/` y `scripts/` en `d4b0e2c`. Un archivo se cuenta como convertido cuando su implementación equivalente pasó a TypeScript y supera los controles aplicables. Los módulos nuevos no aumentan el numerador. Las pruebas, las migraciones SQL, los estilos y los diagramas quedan fuera del conteo. El porcentaje mide archivos, con esfuerzo variable según su función.

### Validación, caché y adaptadores del servidor

La API tiene un chequeo estricto para Node con sintaxis que se puede borrar al ejecutar. Los once puntos de entrada siguen resolviendo sus módulos internos. Los esquemas Zod tipan el cuerpo procesado. El cliente Neon, la caché por instancia, la configuración, la salida de streaming y la auditoría tienen contratos TypeScript. [Configuración del compilador](../tsconfig.node.json) · [Caché de servidor](../api/_lib/dataCache.ts) · [TypeScript en Node.js](https://nodejs.org/api/typescript.html)

CentroAI conserva la selección de candidatos por caso de uso. La transcripción distingue el silencio confirmado por Whisper de un proveedor que falló, que permite pasar a Gemini. R2 conserva la publicación de las variantes y el reintento durable de compensaciones. [UC-11](uml/svg/uc-11-chat.svg) · [UC-12](uml/svg/uc-12-dictado.svg) · [SI-01](uml/svg/si-01-subir-fotos.svg)

### Entradas de la API en TypeScript

Las once funciones se cargan desde archivos `.ts`. El middleware de Vite resuelve los mismos aliases y el router declara el tipo de solicitud y respuesta. Las opciones del handler infieren el cuerpo y la consulta a partir de los esquemas Zod. Los límites de solicitudes tienen ámbitos tipados y validan las respuestas que llegan desde Redis. [Router](../api/_lib/apiHandler.ts) · [Middleware local](../api/_lib/devMiddleware.ts) · [Funciones TypeScript en Vercel](https://vercel.com/docs/functions/runtimes/node-js#using-typescript-with-the-nodejs-runtime)

La rama usa TypeScript 6.0.3 porque el compilador de funciones de Vercel y typescript-eslint consumen su API de JavaScript. Node local carga los imports explícitos `.ts`. El compilador reescribe esas extensiones a `.js` en los artefactos publicados. [Compatibilidad de TypeScript 6 y 7](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/#running-side-by-side-with-typescript-6-0) · [Versiones de typescript-eslint](https://typescript-eslint.io/users/dependency-versions/)

El árbol `api/` está completamente en TypeScript. Los repositorios tipan las proyecciones SQL, y los servicios de inventario, analíticas, análisis de imágenes y borradores tipan los resultados que reciben de sus dependencias. Se conservan las consultas, los prompts y las políticas de caché de cada recorrido.

### Mutaciones del inventario y configuración

Los esquemas de alta, edición, recorte y asignación de propietario se comparten entre cliente y servidor. La proyección pública conserva su lista positiva en tiempo de ejecución. Las referencias a los archivos y a su historial comparten tipos entre edición, compresión y subida, con objetos `File` nativos. [Esquemas de vehículos](../shared/carSchemas.ts) · [Contratos de escritura](../shared/vehicleCommands.ts) · [Fotos del formulario](../src/types/vehiclePhotos.ts)

Una escritura confirmada primero invalida las cachés del navegador y después notifica el cambio a las vistas administrativas. Un rechazo HTTP 4xx permite intentar retirar las fotos recién subidas. Si se pierde la confirmación, se conservan esas fotos. El proveedor de configuración conserva la deduplicación de lecturas, la protección frente a respuestas atrasadas y la invalidación de cotización que preserva las galerías. [Efectos de mutación](../src/services/vehicleMutationEffects.ts) · [UC-05](uml/svg/uc-05-guardar-vehiculo.svg) · [UC-08](uml/svg/uc-08-estados.svg) · [UC-09](uml/svg/uc-09-configuracion.svg)

### Scripts de operación y controles de calidad

Los doce scripts activos de `scripts/` usan módulos `.mts` con chequeo estricto de Node. `npm run migrate`, `npm run check:production-env`, `npm run check:performance`, `npm run check:dependencies`, `npm run audit:security` y `npm run test:integration` conservan sus nombres. Los scripts de ejecución directa se invocan con `node scripts/backup-neon.mts`, `node scripts/migrate-car-owner.mts` y `node scripts/migrate-car-flyers.mts`. Este último conserva `--force`. Vite importa los auxiliares tipados para comprobar el entorno y generar los hashes del HTML final. [Configuración TypeScript de Node](../tsconfig.node.json) · [Node.js 22.18](https://nodejs.org/en/blog/release/v22.18.0#type-stripping-is-enabled-by-default)

El respaldo sigue leyendo vehículos y configuración dentro de una transacción de solo lectura y escribe dos archivos JSON con los nombres y opciones de apertura existentes. Los verificadores de lectura conservan las consultas y sus salidas. Las dos utilidades históricas usan `.mts`. Para revisar la migración de fotos sin escribir, ejecutar `node scripts/archive/migrate-neon-photos-to-r2.mts --dry-run` con `R2_BUCKET_NAME` configurado. [Migración histórica de fotos](../scripts/archive/migrate-neon-photos-to-r2.mts) · [Creación de registros de chat](../scripts/archive/setup-chat-logs.mts)

### Arranque y recorridos de presentación

La entrada de React, la composición de rutas y los contextos de tema y notificaciones pasan al chequeo estricto. El catálogo tipa los filtros, los datos de cada tarjeta y los eventos de navegación. El prefetch sigue usando la misma lectura canónica que la portada. Tailwind procesa las extensiones JSX y TSX durante la convivencia. [Entrada React](../src/main.tsx) · [Rutas](../src/App.tsx) · [UC-01](uml/svg/uc-01-catalogo.svg) · [UC-10](uml/svg/uc-10-carrusel.svg)

Las listas de inventario comparten el contrato de vehículo normalizado, paginación y acciones. Las analíticas distinguen los resultados conectados de los estados sin datos. El chat usa un tipo común para los mensajes de la sesión y conserva la cancelación y lectura por fragmentos. Los diálogos de salida tipan las acciones pendientes y los elementos responsables del foco. [Listas de inventario](../src/types/adminInventory.ts) · [UC-04](uml/svg/uc-04-inventario.svg) · [UC-08](uml/svg/uc-08-estados.svg) · [UC-11](uml/svg/uc-11-chat.svg) · [UC-15](uml/svg/uc-15-analiticas.svg)

| Entrega | Qué se modifica en la fase de código | Criterio de aceptación | Casos |
| --- | --- | --- | --- |
| **0. Diseño previo** | Versionar documentación actual, propuesta, UML y trazabilidad. | Se puede revisar qué cambia y qué comportamiento se compara. | UC-01 a UC-18 |
| **1. Herramientas** | Ampliar TypeScript, ESLint, guardas e imports. Separar configuración DOM, Node y WebWorker. Mantener el chequeo JS durante convivencia. | Un error nuevo en TS falla en CI. Las guardas recorren JS y TS. Local y Vercel reconocen las mismas 11 funciones. | Todos |
| **2. Pilotos** | Tipar mensajes del worker y comandos de foto y propietario. Derivar tipos de Zod y mantener SQL. | Mismos mensajes y respuestas. CAS, historial, carga y fallback caracterizados. | SI-01, UC-06, UC-07 |
| **3. Lecturas y caché** | Introducir puertos y fachadas compatibles antes de separar el archivo actual. | Red y caché sostienen render síncrono, una descarga privada, logout y respuestas tardías. | UC-01, UC-02, UC-03, UC-04 |
| **4. Efectos y persistencia** | Tipar mutaciones, limpiadores y tareas. Separar configuración del Provider en cambios pequeños. | Igualdad de eventos, orden commit/invalidez y semántica de fotos, historial y papelera. | UC-05 a UC-10, UC-14, UC-16 |
| **5. Integraciones** | Extraer adaptadores IA, analíticas y R2 manteniendo contrato HTTP y sin cambiar la prioridad de proveedores en el mismo PR. | Preservar primer fragmento, límites, fallback por capacidad y progreso OCR. | UC-11 a UC-17 |
| **6. Presentación y cierre** | Tipar páginas, hooks y scripts restantes. Actualizar las pruebas que referencian sus rutas. | Tipado estricto, presupuesto, paridad de UI y API y E2E en entorno aislado. | Todos |

### Inventario migrado

Los **207 archivos originales (100 %)** de `src/`, `api/`, `shared/` y `scripts/` tienen su equivalente en TypeScript. El frontend completo se comprueba con `strict` y los scripts de Node entran en la configuración de servidor. El cliente HTTP exige un tipo de respuesta del consumidor o devuelve `unknown`. Los adaptadores de voz definen contratos para captura de audio, reconocimiento nativo y transcripción remota. [TypeScript de aplicación](../tsconfig.json) · [Cliente HTTP](../src/lib/apiClient.ts) · [Captura de audio](../src/services/audio/audioRecorder.ts) · [Transcripción](../src/services/audio/transcriptionService.ts)

La presentación de vehículos incluye las galerías, el recorte, los formularios y el editor de los cuatro ciclos. El Footer se convierte a TSX con el mismo contenido e iframe. El inventario histórico de 207 archivos se conserva como referencia. El estado de cierre incluye la suite y las herramientas. [UC-02](uml/svg/uc-02-ficha.svg) · [UC-05](uml/svg/uc-05-guardar-vehiculo.svg) · [UC-06](uml/svg/uc-06-recorte.svg) · [UC-10](uml/svg/uc-10-carrusel.svg) · [UC-12](uml/svg/uc-12-dictado.svg) · [Footer](../src/components/Footer.tsx)

## Pruebas de paridad por caso de uso

La caja negra compara respuestas HTTP y recorridos de la interfaz. La caja blanca comprueba invariantes que el usuario puede ver sólo ante una carrera, un fallo parcial o una diferencia de caché. Las pruebas existentes que caracterizan estos escenarios están vinculadas a las realizaciones. [Matriz de trazabilidad vigente](uml/README.md#realizaciones-vigentes-y-trazabilidad)

| Casos | Caja negra automatizada | Caja blanca e integración |
| --- | --- | --- |
| UC-01, UC-02 | Portada con snapshot y red demorada, cambio de filtros, galería y 404. Contrato de la primera página, cabeceras y ausencia de campos privados. | Reloj controlado, revalidación compartida con el prefetch, respuesta anterior a una invalidación y discrepancia de revisión de fotos. |
| UC-03, UC-04, UC-15 | Ingresar, cambiar de sección, abrir ficha, cerrar sesión y volver con otra sesión. Un proveedor de métricas falla mientras los indicadores siguen disponibles. | Contar lecturas por sesión, simular conjunto incompleto, resolver una petición después del logout y comprobar la independencia de las fuentes de métricas. |
| UC-05 a UC-08, SI-01 | Alta, edición, recorte, asignación, venta y papelera. Un 4xx mantiene el borrador o informa el conflicto. La confirmación incierta no induce un segundo envío. | Con PostgreSQL aislado, ganar una sola carrera de foto o propietario, preservar historial y venta previa, verificar la outbox y simular el fallo de lectura de la versión posterior al commit. |
| UC-09, UC-10 | Cotización, guía y carrusel se reflejan según su alcance. A 320–420 px y en escritorio se conservan teclado, foco, scroll y borradores. | Reloj inyectado para los cuatro ciclos, exclusión mutua, valores publicados y comprobación de que un cambio de cotización conserva la caché de fotos. |
| UC-11 a UC-13, UC-17 | Consumir el primer fragmento del chat o audio, solicitar dictado, confirmar borrador y cancelar. | Proveedores simulados para verificar plazos, fallback previo al primer fragmento, backpressure, silencio y cierre del iterador. |
| UC-14, UC-16, UC-18 | Respuestas de mantenimiento, sitemap y Open Graph con un caso disponible y uno retirado. | Ejecutar SQL con `TEST_DATABASE_URL`, reservar trabajos concurrentes, persistir avance, descartar resultado reemplazado y proteger fotos aún referenciadas. |

Playwright prueba en Chromium la consulta canónica, los filtros locales y el snapshot durante la revalidación. También comprueba el login, los estados de subida y guardado antes de la confirmación, el conflicto de recorte con el editor abierto y el dictado detenido mientras el permiso está pendiente. En SI-01 se verifica que una foto demorada deje avanzar las demás, que el orden se conserve y que un rechazo compense las subidas confirmadas. La limpieza por rechazo confirmado se encola si falla el borrado inmediato y el reintento vuelve a comprobar las referencias. Las pruebas usan proveedores simulados y el presupuesto de portada se mantiene en 150 KiB gzip. [Recorridos de navegador](../tests/browser/reliability.pw.ts) · [UC-06](uml/svg/uc-06-recorte.svg) · [UC-12](uml/svg/uc-12-dictado.svg)

Antes de integrar un tramo, correr los cinco controles de [AGENTS.md](../AGENTS.md) y los casos correspondientes. La verificación de producción requiere un entorno con credenciales válidas y no equivale a publicar el cambio. El rollback de cada entrega de tipado vuelve a una versión anterior del código que conserva el mismo contrato persistido.
