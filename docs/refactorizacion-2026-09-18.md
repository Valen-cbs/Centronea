> **Nota de referencia histórica (18/09/2026):** Este documento registra decisiones y observaciones de una refactorización anterior. La arquitectura vigente se documenta en [arquitectura.md](arquitectura.md) y [rendimiento_y_cache.md](rendimiento_y_cache.md). (El control de tasa opera en memoria por instancia y la reconciliación de fotos se apoya en la tabla outbox `media_cleanup_jobs` de Neon).

# Refactorización — 18/09/2026

## Resultado y decisiones

Se centralizó la política de vehículos en un esquema compartido, se separó la validación administrativa de los normalizadores de lectura y se trasladó la coordinación SQL/R2 a un servicio. Los endpoints validan UUIDs, distinguen inexistencia de éxito, controlan la lectura administrativa y evitan exponer mensajes de errores internos.

La configuración pública expone sólo cotización y carrusel. La guía del agente se consulta mediante una lectura autenticada. El servidor decide la cotización y la moneda de filtrado tiene semántica explícita. El SQL de catálogo comparte filtros para filas y recuento, usa los precios explícitos de la moneda solicitada y conserva un orden estable.

Se retiraron las cachés de datos entre invocaciones y las políticas HTTP que podían servir vehículos/configuración anteriores. El carrusel revalida y resuelve sus selecciones usando los registros actuales. Esta decisión aumenta consultas a Neon: revisar [rendimiento_y_cache.md](rendimiento_y_cache.md) antes de desplegar.

Los uploads parciales tienen compensación; el borrado SQL se confirma antes de limpiar R2 y los fallos de limpieza se informan sin repetir una escritura exitosa. R2 rechaza URLs de otros dominios y propaga errores por objeto. Se validan tamaño, MIME y firma de imagen.

Chat rechaza roles `system` del cliente, usa el parámetro `maxOutputTokens` del SDK instalado y cancela al desconectarse. Transcripción, TTS y carga IA tienen límites de entrada y de solicitudes. TTS libera conexiones y conserva el texto completo en su fallback. Se retiraron dos modelos Llama que no aparecen en el catálogo actual de Groq.

El lector de streams y la propiedad del micrófono se extrajeron de los hooks. El adaptador local de API tiene rutas declaradas, límites de cuerpo, errores JSON y soporte correcto para sitemap/redirecciones. Se agregó CI de pruebas y build.

## Evidencia

- Neon se inspeccionó con consultas SELECT: `id uuid`, `fotos text[]`, `updated_at timestamptz`, y las columnas españolas de `chat_logs` coinciden con el código. No hizo falta una migración; la documentación anterior estaba desactualizada.
- Las rutas GET de catálogo, detalle, fotos y configuración respondieron 200 al ejecutarlas desde el código local contra Neon. Se verificaron filtros, búsqueda sin resultados y página fuera de rango; el catálogo tenía 55 vehículos durante la comprobación.
- Los catálogos de modelos de Google y Groq respondieron 200. Esta comprobación no ejecuta inferencia ni verifica cuotas.
- La suite cubre contratos HTTP a través de servicios/repositorios con adaptadores simulados, autorización, validación, cambios de cotización, caché, fallos parciales de R2, fallback/cancelación de IA, límites, decodificación UTF-8 y liberación de micrófono.
- El build compila. Rollup informa dos anotaciones de comentarios en Zod que descarta; no impiden la compilación.
- Footer, mapa y estilos no se modificaron. No se agregaron placeholders de ejemplo ni dependencias.

Comandos reproducibles:

```sh
npm test
npm run build
node scripts/verify-api-readonly.mjs
```

El último comando requiere acceso de lectura a Neon usando el entorno configurado. Los tests no necesitan credenciales.

## Límites prácticos

Las escrituras y borrados se probaron con adaptadores simulados; no se publicaron autos, borraron archivos reales ni desplegó el sitio. La interacción de voz con micrófono físico, cuotas de inferencia, métricas de producción y el workflow remoto necesitan verificación en el entorno de despliegue.

Sin Redis, los límites de memoria son locales a cada instancia. El entorno local inspeccionado no tiene Redis configurado; las variables de Vercel pueden ser distintas. `RATE_LIMIT_REQUIRE_REDIS=true` permite exigir un contador compartido.

La limpieza Neon/R2 no constituye una transacción distribuida y no dispone de outbox durable. `cleanupPending` y las cargas de confirmación incierta necesitan reconciliación posterior; se conserva esta limitación explícita en vez de declarar garantías de atomicidad inexistentes.
