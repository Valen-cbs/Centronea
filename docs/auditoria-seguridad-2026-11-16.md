# Auditoría de seguridad de Centronea — 16/11/2026

## Conclusión y alcance

El catálogo es público por diseño; PostgreSQL no se publica por eso. No se encontró una ruta anónima que permita escribir en `autos`, cambiar `deleted_at`, restaurar, vender ni eliminar vehículos. Conocer un UUID o un nombre de columna no concede permisos. Se revisaron las once funciones HTTP, autenticación, esquemas de entrada, repositorios SQL, caché, almacenamiento, chat, configuración, frontend y dependencias.

Se consultaron metadatos de la base indicada en el `.env` y se hicieron GET anónimos a `https://centronea.com`. No se modificaron datos ni permisos de producción, no se ejecutaron ataques de carga ni se desplegaron estos cambios. La base configurada localmente no se puede equiparar automáticamente con la configuración privada de Vercel.

Los GET publicados revisados no mostraron columnas privadas en el catálogo, detalle ni autos del carrusel. La comprobación no demuestra ausencia de ataques históricos: para determinar eso se necesitan registros de acceso y auditoría del proveedor.

| Endpoint | Acceso revisado |
| --- | --- |
| `/api/autos` | GET/HEAD de catálogo público; fotos completas, papelera y vendidos exigen JWT. POST de alta/vaciado/purga exige JWT. GET `action=maintenance` exige el secreto de cron. |
| `/api/autos/:id` y alias de fotos | GET/HEAD público sólo de unidades publicadas; el JWT permite la ficha administrativa. PUT, DELETE y POST de restaurar/vender/revertir/eliminar exigen JWT. |
| `/api/config` | GET/HEAD de claves públicas; `scope=admin`, resumen y analíticas requieren JWT. PUT requiere JWT y una clave de configuración permitida. |
| `/api/login` | POST público con comprobación de credenciales, comparación resistente a timing y límites de intentos. No admite GET. |
| `/api/upload` | GET/HEAD de edición, POST de subida y DELETE de limpieza requieren JWT. Valida formatos de imagen y restringe operaciones a las claves del bucket. |
| `/api/parse-car` | POST administrativo, autenticado, con entrada y salida estructuradas. No guarda el auto automáticamente. |
| `/api/chat` | POST público limitado; devuelve texto en streaming y registra la conversación. Sin operaciones de modificación de inventario. |
| `/api/transcribe` | POST público limitado, audio y tamaño validados. |
| `/api/tts` | GET/HEAD y POST públicos limitados; sólo frases genéricas exactas en GET tienen caché compartida. |
| `/api/sitemap`, `/api/og-preview` | GET público de unidades publicadas; la vista previa valida UUID y escapa el HTML. Otros métodos rechazados. |

## Confidencialidad: qué puede ver un visitante

El contrato público permite exclusivamente `id`, marca, modelo, color, combustible, transmisión, ubicación comercial, año, kilómetros, precios publicados, descripción, estado comercial, tipo de vehículo, fotos publicadas, cantidad de fotos, condiciones comerciales de financiación y las revisiones técnicas de caché (`revision`, `version`).

Permanecen privados `propietario`, `propietario_entidad`, `fotos_historial`, `deleted_at`, `sold_at`, fechas internas de alta/edición, imagen origen del OCR y cualquier columna futura que no se añada expresamente al contrato. La financiación publicada es información comercial destinada al cliente. Las descripciones y las fotos también son públicas: no deben contener documentos personales, costos internos o datos de terceros.

La proyección ahora utiliza una lista de campos permitidos en `shared/publicAuto.js`, aplicada al catálogo, detalle y vehículos hidratados del carrusel. El carrusel también filtra sus propiedades superiores; sus cuatro ciclos y exclusión mutua se conservan. La guía de negocio y las credenciales de analíticas no se incluyen en `/api/config` público.

Las URLs de fotos ya publicadas se pueden copiar y compartir; R2/CDN no debe usarse para documentos privados. El borrado de un vehículo no revoca copias descargadas ni garantiza la desaparición inmediata de imágenes almacenadas en cachés externas.

## Integridad y ataques revisados

| Ataque o riesgo | Evidencia y tratamiento |
| --- | --- |
| Escritura anónima / acceso a objetos por UUID | POST, PUT y DELETE administrativos requieren firma JWT válida antes de consultar SQL. Pruebas recorren las transiciones de archivo y los listados privados. No se encontró un bypass anónimo. |
| Asignación masiva de `deleted_at`, `sold_at`, ID o fechas | Ya no se permitía escribirlos en SQL desde el formulario. Ahora los esquemas rechazan explícitamente propiedades desconocidas con 400, incluso con token válido. Los cambios de sección sólo se hacen con acciones administrativas. |
| Filtración de columnas nuevas | Se sustituyó la exclusión de unos pocos nombres por un contrato público cerrado. Las pruebas inyectan una columna privada desconocida y verifican que no salga por ninguna representación pública. |
| Inyección SQL | Valores del usuario parametrizados con el driver de Neon; los fragmentos `sql.unsafe` revisados se construyen con listas cerradas o constantes del servidor. UUID y orden se validan. Pruebas verifican que texto malicioso de búsqueda no se convierta en SQL ejecutable. |
| Confusión o reutilización de JWT | Se exigen HS256, emisor `centronea`, audiencia `centronea-admin`, sujeto `admin`, emisión y vencimiento, antigüedad y duración máximas de 12 horas. Se acota el tamaño del token y se rechazan secretos menores de 32 bytes. **Las sesiones emitidas antes de este cambio deberán volver a iniciar sesión al desplegarlo.** |
| SSRF mediante una foto guardada | Riesgo encontrado: OCR descargaba cualquier URL HTTP/HTTPS almacenada, seguía redirecciones y no acotaba bytes. Ahora sólo acepta HTTPS del origen y ruta base de `R2_PUBLIC_URL`, sin credenciales/query/fragmento ni redirecciones. Rechaza destinos locales, externos y descargas fuera de contrato. Requiere poder modificar fotos; no se encontró un punto público anónimo que permita hacerlo. |
| Respuestas administrativas en caché compartida | Respuestas con autorización y rutas protegidas llevan prohibición explícita para CDN y Vercel. Los errores previos al streaming tampoco se cachean. Las claves de memoria de lecturas públicas y administrativas no comparten datos. |
| Solicitudes de otro sitio desde un navegador | Se rechazan mutaciones con `Sec-Fetch-Site: cross-site`. El control real de escritura sigue siendo el Bearer JWT; una cabecera de origen no autentica a nadie. No se usan cookies de sesión enviadas automáticamente. |
| XSS y robo de sesión | React escapa texto y no se encontraron sumideros `dangerouslySetInnerHTML`/`eval` en el código revisado. El build reemplaza `script-src 'unsafe-inline'` por hashes de los scripts/handler legítimos del HTML final. Se agregan cabeceras contra framing, detección de tipo indebida y filtración de referer. Los tokens siguen en `sessionStorage`: un XSS o script de terceros comprometido conservaría impacto alto. |
| Credenciales incluidas accidentalmente en frontend | El build y el verificador rechazan variables sensibles con prefijo `VITE_`. Se retiró el fallback `VITE_NEON_DATABASE_URL` de migraciones y respaldo. No se encontraron claves sensibles `VITE_` configuradas en el entorno local; `.env` no está versionado. |
| Dependencias vulnerables | La auditoría inicial encontró `minimatch` vulnerable por amplificación de patrones en las herramientas de desarrollo. Se actualizaron las dependencias compatibles del lockfile. El `npm audit` posterior informó cero alertas conocidas. No constituye una garantía sobre vulnerabilidades futuras. |
| Prompt injection | El chat no tiene herramientas para editar inventario ni acceso a credenciales por su contexto. Una instrucción maliciosa puede afectar la respuesta comercial, pero no concede autorización administrativa. La guía incluida en un prompt no debe contener secretos: las instrucciones anti-extracción no son una frontera criptográfica. El OCR debe ser revisado comercialmente por un operador. |

## Disponibilidad y confiabilidad

Las descargas del OCR tienen un máximo de 8 MiB verificado también durante el streaming, MIME acotado y plazo total de descarga de 10 segundos. Un archivo grande o una respuesta interminable ya no se acumula sin límite en memoria. Los fallos siguen registrados para reintento sin sustituir una financiación válida por un falso resultado negativo.

La caché mantiene su respuesta canónica `/api/autos`, SWR de Edge y snapshots locales; no se agregaron parámetros de invalidación ni consultas a Neon por cada visita. Se acotan a 100 los trabajos distintos simultáneos por instancia de caché, conservando la deduplicación. Sitemap reutiliza datos hasta 120 segundos. Los listados públicos con filtros y el detalle/fotos tienen límites por IP antes de SQL; la lectura canónica del catálogo conserva su camino de caché sin una consulta extra a Redis.

Chat, transcripción, TTS y extracción admiten límites compartidos mediante Redis REST. Se reutiliza el par `LOGIN_REDIS_REST_URL/TOKEN` o se configura `RATE_LIMIT_REDIS_REST_URL/TOKEN`. Cada reserva es atómica, tiene TTL y usa HMAC de IP. El login ya contaba con reserva compartida opcional. Si el Redis configurado falla se responde 503; no se degrada silenciosamente a consumo sin límite. Sin credenciales compartidas, sigue habiendo sólo protección local por instancia. Eso **no detiene un ataque distribuido** ni fija un tope global de gasto.

El backup ahora lee autos y configuración en una misma transacción `RepeatableRead`, de sólo lectura; conserva el formato del archivo de autos y genera un segundo archivo de configuración. No respalda los bytes de R2, todo PostgreSQL ni los registros de chat. Hace falta guardar respaldos fuera del equipo y ensayar la restauración. Los archivos contienen información interna y no se deben publicar.

Se ejecutó y verificó este respaldo sobre la base configurada: 65 registros de `autos` conservados (incluye archivos, no representa el stock público) y configuración. Archivos locales ignorados por Git: `backups/backup-neon-autos-2026-11-16T03-42-09-791Z.json` y `backups/backup-neon-config-2026-11-16T03-42-09-791Z.json`. No se hizo una restauración ni se escribieron datos en Neon.

Se mantiene el cron existente diario a las 07:00 ART, autenticado con `CRON_SECRET`, y las outbox durables de fotos/OCR. No se agregaron funciones serverless ni crons que mantengan Neon despierto.

## Pendientes del entorno y activación

1. **Rotar la contraseña administrativa.** La contraseña del `.env` local no alcanza el mínimo de 16 caracteres que ahora verifica el proyecto. El secreto JWT local sí alcanza el mínimo. Usar una contraseña aleatoria o frase fuerte y distinta de las claves de infraestructura; actualizar Vercel y el acceso del operador de manera coordinada. Para revocar todas las sesiones, rotar también `ADMIN_JWT_SECRET`. No se cambiaron credenciales existentes automáticamente.
2. **Activar los contadores compartidos.** El `.env` local no configura ninguno de los pares Redis. Cargar ambas variables del par en Vercel y comprobar su conectividad. No se provisionó un servicio externo ni se conoce desde esta auditoría si el despliegue tiene otras variables privadas.
3. **Sustituir el rol propietario de la aplicación.** La conexión examinada usa un propietario con `BYPASSRLS`, `CREATEROLE` y `CREATEDB`; las cinco tablas revisadas no tienen RLS, ni concesiones a `PUBLIC`. No se encontraron roles `anon`/`authenticated` en la consulta inicial. Esto no expone la tabla a visitantes, pero agrava una filtración de `DATABASE_URL`. Se deja `docs/security-runtime-role.sql` para preparar un rol sin DDL, propiedad ni bypass. Requiere habilitar su login, configurar la credencial en Vercel y comprobar operaciones en staging. El rol conserva DML porque el backend administra el inventario: una credencial de ese rol robada todavía permite cambiar datos. Las migraciones se ejecutan con una credencial propietaria separada.
4. **Verificar las fronteras de infraestructura.** Confirmar en Neon si Data API está habilitada y sus roles/políticas, respaldos/PITR y retención; en Cloudflare, bucket sin escritura pública y token R2 restringido al bucket; en Vercel, WAF, alertas y límites de gasto; en Google/Groq, cuotas de uso. No se obtuvo acceso administrativo a esos paneles. No habilitar una Data API pública sobre tablas internas. Activar MFA en las cuentas de proveedores y el repositorio.
5. **Desplegar y verificar.** Estos cambios están en el workspace. Tras el despliegue, volver a ingresar al admin, ejecutar una edición/restauración en staging, repetir `npm run audit:security` y comprobar las cabeceras CSP y errores del navegador. Las copias antiguas de datos ya entregadas a terceros no se pueden retirar retroactivamente.

## Verificación y límites de la evidencia

Se agregaron pruebas de tokens adulterados/expirados, duración y contexto incorrectos; autenticación de las acciones; asignación de campos internos; proyección pública; SSRF; tipo/tamaño de imágenes; fallos del limitador compartido; acotamiento de concurrencia; secretos públicos y CSP. Las pruebas con Redis usan respuestas simuladas: no validan un servicio Redis aún no configurado.

La suite PostgreSQL separada requiere `TEST_DATABASE_URL` a una base de pruebas. No se ejecuta contra la base real de negocio. El equipo tiene CLI de Docker pero su motor no está disponible; la prueba de integración OCR se adaptó a URLs válidas y streams HTTP reales para su ejecución en CI.

`npm run check:production-env` falla deliberadamente ante la contraseña local que no cumple el nuevo mínimo; es un pendiente real del entorno, no una validación aprobada.

Resultado de la validación local: **130 archivos y 1218 pruebas aprobados**; `check:types`, `lint` y `check:performance` aprobados. Bundle inicial: 146613 bytes gzip, dentro del máximo de 153600 bytes. `npm audit`: cero vulnerabilidades conocidas después de actualizar el lockfile. La suite emite mensajes de happy-dom sobre un iframe de informes; las pruebas de UI finalizan aprobadas. No se cambió ese iframe.

Fuentes primarias para los controles: [OWASP REST Security](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html), [OWASP Mass Assignment](https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html), [prioridad de cabeceras de caché de Vercel](https://vercel.com/docs/caching/cache-control-headers) y [modelo de permisos de Neon Data API](https://github.com/neondatabase/website/blob/main/content/docs/data-api/access-control.md). Las conclusiones específicas de Centronea provienen del código, pruebas y lecturas descritas; no de esas páginas.
