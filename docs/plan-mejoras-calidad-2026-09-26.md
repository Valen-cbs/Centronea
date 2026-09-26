# Plan de mejora de calidad — Centronea

Base: `main` en `7e12a59d4678deca44135f46774e176c8c56bd80`. Rama: `codex-calidad-20260926`.

## Cambios de esta rama

| Prioridad | Riesgo | Cambio | Verificación |
| --- | --- | --- | --- |
| Alta | Un segundo DELETE sobre un auto en papelera lo borraba físicamente | El endpoint actualiza `deleted_at` sólo si el auto está activo y responde de forma idempotente; la eliminación física queda en vaciado y purga | Contrato HTTP para primera y segunda llamada; revisión del SQL |
| Alta | El cron compartía la URL cacheable del catálogo y dependía de una cabecera no confiable | `/api/maintenance` se reescribe a `api/autos.js`, responde `no-store` y sólo purga autos vencidos o reintenta limpiezas pendientes | Pruebas de la ruta pública y caché; verificar una ejecución real en logs de Vercel |
| Alta | El prompt de respaldo prometía financiación y garantía no autorizadas | Texto prudente alineado con las reglas comerciales del proyecto | Prueba del prompt cuando falta guía configurada |
| Media | CI fallaba al asignar `global.navigator` | Stubs de Vitest con limpieza entre pruebas | Suite completa en CI |
| Media | Fotos de autos en papelera visibles por la ruta pública | Consulta de fotos filtra `deleted_at IS NULL` | Prueba de respuesta 404 en origen |

La cola de limpieza de imágenes se crea una sola vez en el trigger de eliminación física. El DELETE administrativo ya no encola ni borra fotos de un auto recuperable.

## Antes de integrar o desplegar

1. El cron no requiere secreto. Su ruta es pública y puede invocarse manualmente: confirmar que su respuesta no se cachea, monitorear los logs y mantener sus acciones limitadas a purga vencida y reintentos acotados.
2. Confirmar que la guía `agent_business_guide` configurada en Neon tampoco incluye condiciones comerciales no autorizadas. La rama sólo corrige el respaldo versionado.
3. Ejecutar `npm test`, `npm run check:types`, `npm run lint`, `npm run check:performance` y `npm run check:production-env` con el entorno completo. Verificar el cron en logs tras desplegar.
4. Probar en una base aislada la secuencia crear → papelera → segundo DELETE → restaurar → vaciar, y confirmar exactamente un trabajo `media_cleanup_jobs` por foto al borrar físicamente. CI usa dobles de SQL y no demuestra el comportamiento de triggers.
5. Considerar la ventana de caché pública para fotos: la consulta en origen responde 404 al borrarlas, pero una copia CDN previamente servida puede permanecer hasta su revalidación; las URL públicas de R2 siguen accesibles durante la retención para permitir restaurar el auto.

No se cambia el esquema de datos ni se agregan funciones serverless.
