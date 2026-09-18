# Arquitectura y contratos actuales

Actualizado el 18/09/2026. Esta es la referencia técnica vigente.

## Responsabilidades

```text
React: vistas → hooks de estado → servicios de aplicación → cliente HTTP
API: endpoints → validación/autenticación → servicios → repositorios y adaptadores
Reglas compartidas: shared/carSchemas.js y shared/speechCleaner.js
```

- `shared/carSchemas.js`: reglas de vehículo, estados admitidos, precios, año, kilometraje y fotos. El formulario y la API usan la misma política (Information Expert).
- `src/lib/carNormalizer.js`: transforma lecturas para presentación. `carForm.js` valida escrituras; su dependencia Zod se carga con la administración.
- `autoService`: coordina persistencia y limpieza de fotos (Controller). El repositorio de autos sólo ejecuta SQL (SRP).
- `storageService`, `speechService` y los proveedores de IA aíslan las APIs externas. Los tests sustituyen esos límites para reproducir fallos (Protected Variations).
- `readTextStream`: decodifica UTF-8 y cancela/libera lectores para chat y Live. `LiveAudioCapture` posee el hardware y descarta permisos concedidos después de cerrar la sesión.
- Los hooks conservan los estados y eventos de la interfaz. La antigua selección condicional de hooks `useAutos` fue retirada; su archivo sólo reexporta los hooks explícitos.

Estos límites aplican GRASP y SOLID a responsabilidades concretas; no se agregaron interfaces o clases vacías ni una librería global de estado.

## API

| Ruta | Contrato |
| --- | --- |
| `GET /api/autos` | Catálogo público, portada y cantidad de fotos; `{data,total}`. |
| `GET /api/autos?photos=all` | JWT requerido; búsqueda administrativa y fotos completas. |
| `POST /api/autos` | JWT, vehículo validado; 201 con `{ok,id}`. |
| `GET /api/autos/:id` y `/fotos` | UUID válido; 404 si no existe. |
| `PUT /api/autos/:id` | Reemplazo completo validado y JWT; 404 si no existe. |
| `DELETE /api/autos/:id` | JWT; 404 si no existe. El servidor coordina la limpieza R2. |
| `GET /api/config` | Sólo cotización y configuración del carrusel. Las selecciones se resuelven desde vehículos actuales. |
| `GET /api/config?scope=admin` | JWT; configuración completa, incluida la guía del agente. |
| `PUT /api/config` | JWT; sólo cotización, carrusel o guía, con validación específica. |
| `POST /api/login` | Credenciales, comparación timing-safe y rate limit; JWT HS256 de 12 horas. |
| `POST /api/upload` | JWT, JPEG/PNG/WebP, firma binaria y hasta 3 MiB decodificados. |
| `DELETE /api/upload` | JWT; sólo URLs de R2 propio bajo `autos/` sin referencias actuales en vehículos. |
| `POST /api/chat` | Roles user/assistant, último mensaje user; streaming, cancelación y timeout. |
| `POST /api/transcribe` | Base64 válido, MIME de audio permitido, límite de 3 MiB y rate limit. El prompt se decide en el servidor. |
| `GET/POST /api/tts` | Texto de 1 a 5000 caracteres, voz y velocidad validadas, rate limit y liberación del websocket. |
| `POST /api/parse-car` | JWT y rate limit; salida de IA validada antes de entregar la ficha. |

Métodos no admitidos: 405 con `Allow`. Validación: 400. Autenticación: 401. Rate limit: 429 con `Retry-After` en segundos. Las excepciones inesperadas devuelven un mensaje genérico y se registran en el servidor.

## Precios y SQL

La tasa se consulta en Neon. Se ignora cualquier `rate` enviado por el cliente. Para filtros ARS se prioriza el precio explícito ARS; para USD, el explícito USD. Sólo se convierte cuando falta el precio de la moneda solicitada, sin redondear umbrales. El orden por precio usa el equivalente ARS.

Una única relación SQL filtrada alimenta el resultado y el recuento. La búsqueda admin incluye descripción, estado, kilometraje y precios también cuando la página pedida queda fuera de rango. Sólo los nombres de orden y proyecciones constantes usan `sql.unsafe`; los valores del cliente son parámetros SQL.

## Escrituras y fotos

La escritura SQL se confirma antes de retirar fotos antiguas. El borrado espera al adaptador R2; si falla después de confirmar la escritura, responde `{ok:true,cleanupPending:true}` y registra el fallo. El panel informa que la limpieza sigue pendiente; no repite la escritura ni intenta deshacer un cambio confirmado.

Los uploads se hacen en grupos de tres. Si alguno falla, se espera el grupo y se limpian las cargas exitosas. Ante un error de red que deje incierta la confirmación de una escritura, el cliente conserva las fotos para evitar borrar un archivo que pudo quedar referenciado.

No existe una transacción distribuida Neon–R2 ni una cola durable de reintentos. Las limpiezas fallidas y las cargas con confirmación incierta requieren reconciliación. La comprobación de referencias reduce el riesgo de borrar fotos compartidas, pero no bloquea futuras escrituras concurrentes. Un outbox requiere una migración y un worker definidos para ese propósito.

## IA y voz

El SDK instalado utiliza `maxOutputTokens`. Chat espera hasta 8 segundos por el primer fragmento de cada candidato y tiene un límite total de 45 segundos. El fallback ocurre antes de empezar la respuesta. La desconexión cancela al proveedor; una interrupción posterior se comunica al cliente.

El inventario y la guía se leen en cada petición. Si no se puede verificar el inventario, se responde 503. Las listas de modelos disponibles se comprobaron mediante los catálogos de Google/Groq el 18/09/2026; eso no verifica cuotas, latencia o calidad de inferencia.

El fallback TTS conserva el texto completo segmentándolo. Su respuesta no se guarda en cachés compartidas, ya que puede incluir contenido de una conversación.
