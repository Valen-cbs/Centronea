> Referencia histórica. Los contratos técnicos actuales y las correcciones del 18/09/2026 se documentan en [arquitectura.md](arquitectura.md) y [refactorizacion-2026-09-18.md](refactorizacion-2026-09-18.md). El esquema SQL vigente está en [esquema-verificado.sql](esquema-verificado.sql).

# Auditoría técnica y mejoras locales — 14/09/2026

## Alcance y evidencia

Revisión de la estructura, rutas públicas y administrativas, catálogo, detalle, configuración, cliente HTTP, repositorios, almacenamiento de imágenes, configuración Vite/Vercel, documentación y pruebas. No equivale a una auditoría exhaustiva de cada interacción de voz/IA ni a una certificación SOLID, GRASP o de accesibilidad. No se ejecutaron escrituras en Neon, eliminaciones en R2 ni despliegues. No se leyeron secretos de .env.

La línea base local pasó 28 pruebas y el build. La suite ampliada agrega tres regresiones del repositorio de configuración. Los tiempos del build no representan latencia de producción. Las afirmaciones anteriores de 0 ms, 98% de hits y latencias globales en README y documentación no tienen mediciones adjuntas y no deben tomarse como garantías.

## Cambios aplicados

- Catálogo y administración ignoran respuestas de consultas superadas y posteriores al desmontaje. Se conserva la deduplicación HTTP existente.
- Los filtros de inicio reinician la página en el mismo evento, evitando pedir primero una página vieja con filtros nuevos.
- El catálogo distingue errores de resultados vacíos, permite reintentar y anuncia carga/resultados a lectores de pantalla.
- Caché de sesión del catálogo admite resultados vacíos; búsquedas con precio o moneda no contaminan la vista por defecto. La moneda se propaga al servicio existente.
- Buscador reserva espacio para limpiar, dictar y buscar, y usa el envío del formulario también al pulsar la lupa.
- Navegación por teclado: salto al contenido y controles de fotos visibles al recibir foco. La entrada animada de tarjetas respeta movimiento reducido.
- Guardar configuración invalida la copia local del repositorio y la próxima lectura vuelve a Neon. Una lectura iniciada antes de guardar no repuebla la caché. No se cachea un mapa incompleto al escribir desde una función fría.
- El contexto del carrusel confirma primero la persistencia del backend y propaga errores al modal existente; evita mostrar éxito cuando falla el guardado.

Footer, mapa, formularios de vehículos y reglas de negocio de precios se conservaron. No se incorporaron dependencias.

## Hallazgos pendientes, por prioridad

| Área | Evidencia local | Próximo paso necesario |
| --- | --- | --- |
| Frescura de catálogo | RAM con TTL de 15 minutos y HTTP con SWR de 24 horas; invalidación solamente en el proceso que escribe | Definir frescura aceptable y validar invalidación distribuida de CDN y procesos con dos instancias antes de modificar política |
| Cotización | `DEFAULT_FALLBACK_RATE = 1350` en autosRepository; se admite cotización enviada por cliente | Centralizar resolución desde Neon y definir comportamiento si falta la cotización; eliminar fallback altera orden y conversiones durante errores |
| Cloudflare | `r2.dev` aparece en preconnect; carga mediante R2 y fotos completas sin variantes responsivas | Verificar dominio real servido, tamaños y caché; configurar dominio propio y variantes sin inventar URLs ni migrar objetos a ciegas |
| SQL | `COUNT(*) OVER()` y búsqueda ILIKE; consulta de recuento fuera de rango no replica todos los campos del buscador admin | Obtener esquema e índices reales, planes EXPLAIN y distribución de datos antes de crear índices o reescribir consultas |
| Documentación DB | README muestra fotos JSONB, repositorio utiliza arrays PostgreSQL y cardinality | Contrastar con esquema real de Neon antes de preparar migraciones |
| Capas | SQL aislado mayormente en repositorios; autosRepository también elimina archivos R2; sitemap consulta SQL directamente | Extraer coordinación de borrado a servicio con ejecución durable y pruebas de fallos parciales; conservar contrato actual |
| React | Fachada useAutos selecciona hooks condicionalmente; no se localizaron consumidores directos | Mantener compatibilidad y definir contrato antes de retirar o cambiar API |
| Configuración pública | GET devuelve todas las claves de configuracion | Revisar claves reales y consumidores para establecer exposición pública explícita |
| Git/CI | Árbol inicial limpio; dist y secretos ignorados; sin .github | Establecer checks de pruebas/build y preview según proveedor y rama protegida reales |
| UX restante | Modales, voz, galería, formularios y navegación requieren interacción real | Validar escritorio/móvil, teclado, foco de modales, contraste y lector de pantalla en preview |

## Arquitectura objetivo

Presentación → hooks/controladores → servicios de aplicación → repositorios/adaptadores → Neon/R2. Cada capa debe tener una responsabilidad concreta y contratos verificables. Las interfaces o clases adicionales sólo se justifican si reducen acoplamiento real. El repositorio debe persistir datos; un servicio debe coordinar datos y archivos. Configuraciones comerciales provienen de Neon; parámetros técnicos de seguridad, paginación y límites no necesitan consultas a base de datos por cada uso.

## Validación pendiente de producción

Medir LCP, INP y CLS en móvil; p50/p95 de catálogo con caché fría/caliente; número de consultas por interacción; planes SQL; peso y transferencia de fotos; respuesta posterior a editar un vehículo desde otra sesión. Comprobar región de funciones frente a Neon y entorno preview separado. No se afirma una mejora porcentual sin comparación bajo las mismas condiciones.

## Referencias oficiales consultadas

- React, limpieza de efectos y respuestas fuera de orden: https://react.dev/reference/react/useEffect
- Neon, driver HTTP y WebSockets: https://neon.com/docs/serverless/serverless-driver
- Vercel, políticas CDN: https://vercel.com/docs/caching/cache-control-headers
- Cloudflare, buckets públicos y dominio propio: https://developers.cloudflare.com/r2/buckets/public-buckets/
- Cloudflare, r2.dev no destinado a producción: https://developers.cloudflare.com/r2/platform/limits/
