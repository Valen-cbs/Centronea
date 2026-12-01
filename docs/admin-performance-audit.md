# Rendimiento de los recorridos administrativos

La revisión cubre navegación, inventario, carrusel, edición, fotos, guardado,
subidas, recorte, cambios de estado, configuración y confirmaciones.

| Interacción | Comportamiento y presupuesto de trabajo |
| --- | --- |
| Inicio e inventario | Una instantánea privada alimenta el resumen, los listados y la cola de propietarios. Su vigencia es de cinco minutos. La última lectura queda en RAM hasta el fin de la sesión de doce horas y se muestra mientras se revalida al recuperar el foco o entrar a una vista. |
| Publicados, vendidos, papelera | Filtros, orden y paginación en memoria; comparten la misma descarga. |
| Configurar carrusel | Usa `useAdminInventoryRows`, igual que los listados. Muestra la última instantánea privada mientras comparte la revalidación con Inicio. Propietarios puede sumarse a esa lectura. Proyecta publicados y reacciona a los cambios de inventario. Los cuatro ciclos conservan su lógica de selección. |
| Editar vehículo | Muestra una fila completa de la sesión. Si venció su vigencia, comparte la revalidación del inventario. El formulario se puede guardar con la revisión observada y SQL rechaza una edición concurrente. Una URL directa sin caché descarga el detalle. |
| Alta de vehículo | El formulario se monta al abrirlo. Después de validar, muestra el progreso y permite volver al inicio. Si falla, el aviso permite recuperar el borrador y sus fotos en la misma pestaña. |
| Guardar ficha | Optimiza y sube los archivos pendientes mientras el usuario navega. Muestra el resultado cuando llega el recibo de la API, que conserva las comprobaciones de revisión y la protección ante altas repetidas. |
| Abrir fotos | La galería usa las fotos del inventario. La tira y los gestos usan miniaturas. Al abrir una foto, el visor muestra su miniatura mientras descarga el original seleccionado. |
| Abrir y mover recorte | Usa la imagen de vista previa. Los controles no esperan la lectura de respaldo por CORS. |
| Aplicar recorte | Cuando termina la exportación local, vuelve a la galería con la vista previa y el guardado en curso. El servidor comprueba la URL original y conserva el historial. Si falla, reaparece la foto anterior y se informa el error. |
| Subir fotos | Un worker local procesa una foto por vez en navegadores compatibles; máximo 1600 px y miniatura de 640 px. Hasta tres subidas concurrentes. Fallback con encoder asíncrono; no se copia el archivo original grande a base64. |
| Vender, eliminar, restaurar, vaciar | Mantiene confirmaciones, estados ocupados e invalidación tras la escritura. La limpieza durable de R2 continúa en segundo plano. |
| Asignar propietarios | Proyecta la cola desde el inventario vigente o reutiliza la última consulta de pendientes. Puede mostrar una copia retenida mientras actualiza. Comparte una lectura de inventario en curso y consulta directamente los pendientes si no hay ninguna o si el inventario resulta incompleto o falla. SQL sólo asigna si la unidad sigue pendiente. El panel puede precargar la primera portada desde la cola en memoria. Cuando se ve esa portada, se adelanta la siguiente miniatura. |
| Cotización y guía comercial | Reutiliza sus cachés existentes. Guardar requiere confirmación del servidor; no se anuncian éxitos anticipados. |
| Actividad e informes | Reutiliza los datos administrativos vigentes. La carga del informe externo depende del proveedor del iframe. |
| Voz e IA administrativas | El panel ajusta el dictado en varios renglones y conserva el texto mientras revisa el audio. Intenta la primera vista previa aproximadamente a los 1,4 s si Web Speech no entregó texto. La vista previa usa un WAV de la misma pista, con hasta seis consultas secuenciales sobre los primeros 20 s. El resultado final se obtiene del audio completo y puede recurrir a otro modelo configurado si el primero reporta baja confianza. |

## Medición local

Chrome/Edge headless, 65 vehículos simulados, anchos de 320, 390 y 1440 px.
Los servicios simulados demoran 80 ms en confirmar escrituras y 600 ms en
devolver la imagen de respaldo por CORS. No se modificó stock real.

- Inventario, vendidos y papelera: aproximadamente 3–13 ms hasta el siguiente cuadro.
- Edición y carrusel ya preparados: aproximadamente 4–13 ms, sin consultas adicionales al abrirlos.
- Editor de recorte: aproximadamente 12–17 ms, sin lecturas de API antes de aplicar.
- Seleccionar cuatro fotos 4032 × 3024: aproximadamente 3 ms para reflejar la selección.
- Durante la subida con worker: intervalos de aproximadamente 17 ms entre cuadros en una corrida; hasta 50 ms en otras repeticiones.
- Guardado de ficha: feedback visual en aproximadamente 11–14 ms; la confirmación completa conserva el tiempo de red y del servidor.

Son mediciones del cliente con servicios simulados, no tiempos garantizados de
producción ni una promesa de que transferir o guardar archivos sea instantáneo.

## Caché e infraestructura

Los datos privados quedan sólo en memoria y se aíslan por sesión. Las mutaciones
invalidan la caché; las ediciones de otra pestaña también la descartan. No se
agregaron funciones serverless, crons ni consultas para mantener Neon despierto.
La portada conserva una única solicitud limpia a `/api/autos` y sus políticas SWR.

Las vistas y las precargas usan `vehiclePhotoUrls.thumbnail`. El visor completo y el editor usan `vehiclePhotoUrls.original`. Los datos del vehículo conservan la referencia original para las escrituras y el historial. Para una foto con ambas variantes, cada vista usa la misma URL de miniatura de R2, incluso si la referencia guardada usa un alias anterior. Para una foto histórica del bucket sin variante, Vercel genera y cachea la miniatura de 640 px bajo una URL estable. El dominio autorizado proviene de `R2_PUBLIC_URL`. [Resolución de fotos](../src/lib/photoDisplayUrl.ts) · [Configuración de Vercel](../vercel.ts)

Una medición previa en producción registró 2,19 s para la primera
lectura privada completa (65 filas) y 121 ms para la consulta posterior de
pendientes. Al abrir una pestaña sin memoria privada, el primer resultado sigue
dependiendo del servidor. Las lecturas privadas exponen `inventory-read` para el
inventario completo y `owner-queue-read` para la cola específica en `Server-Timing`.

## Medir altas y ediciones

En DevTools, la pestaña Network del `POST /api/autos` o `PUT /api/autos/:id`
muestra estas métricas en `Server-Timing` una vez validada la petición:

| Métrica | Intervalo |
| --- | --- |
| `vehicle-save` | Ejecución del servicio de guardado hasta obtener el recibo o el error. |
| `vehicle-write` | Llamada de escritura a Neon, incluida la confirmación de la transacción y su revisión por trigger. |
| `catalog-revision` | Lectura de la revisión global después de confirmar la escritura. Si falla, el recibo del guardado mantiene `version: null`. |

Comparar con `centronea:admin:photo-prepare`, `centronea:admin:photo-upload`
y `centronea:admin:vehicle-save` en la pestaña Performance del navegador. La
métrica de escritura incluye red, espera y ejecución de Neon. Comparar varias
altas y ediciones de prueba con y sin fotos nuevas, después de inactividad y
con Neon activo. Usar el p50 y el p95 de cada etapa para decidir si conviene
agrupar la escritura y la lectura de revisión en una transacción HTTP.

Las pruebas de navegador demoran respuestas para comprobar el uso de la caché,
la navegación durante el guardado y la recuperación tras un conflicto. La suite SQL
verifica historial y concurrencia en una base aislada. [Pruebas de navegador](../tests/browser/reliability.pw.ts)
