# Frescura y rendimiento

Política vigente desde la refactorización del 18/09/2026.

Catálogo, detalle, fotos, configuración, sitemap y OpenGraph usan `Cache-Control: no-store`. No conservan snapshots de datos en RAM entre peticiones. La configuración comparte únicamente lecturas simultáneas; una escritura separa la siguiente lectura de cualquier consulta anterior todavía en vuelo.

Esto hace que una nueva petición posterior a una escritura confirmada consulte Neon, incluso cuando la atiende otra instancia. No implica actualización automática de una pestaña que no realiza nuevas consultas. Las consultas que ya estaban en vuelo pueden representar el estado anterior.

El catálogo cliente puede mostrar un snapshot de hasta 60 segundos mientras revalida. Las mutaciones borran ese snapshot local. Un 404 de detalle retira el vehículo precargado. El carrusel vuelve a pedir su catálogo y la API resuelve sus IDs seleccionados usando los registros actuales.

Los bundles versionados conservan su caché inmutable. Las imágenes de R2 conservan un año de caché con nombres únicos. Las listas de URLs son datos mutables y no usan esa política.

## Coste y futuras mediciones

Eliminar el TTL de catálogo y la caché CDN aumenta lecturas de Neon y puede aumentar la latencia respecto de un acierto de CDN. Es un intercambio explícito para asegurar frescura sin una infraestructura de invalidación distribuida.

Antes de reintroducir caché compartida, medir solicitudes por navegación, p50/p95, carga de Neon y latencia tras una edición desde dos sesiones. Definir entonces una ventana de frescura y un mecanismo de invalidación o versionado verificable. No hay mediciones que respalden los anteriores porcentajes de aciertos ni promesas de 0 ms.

La suite local y el build verifican comportamiento y compilación; no certifican Web Vitals ni el rendimiento del sitio publicado.
