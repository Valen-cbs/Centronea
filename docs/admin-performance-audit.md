# Rendimiento de los recorridos administrativos

La revisión cubre navegación, inventario, carrusel, edición, fotos, guardado,
subidas, recorte, cambios de estado, configuración y confirmaciones.

| Interacción | Comportamiento y presupuesto de trabajo |
| --- | --- |
| Inicio e inventario | Una instantánea privada por sesión y vigencia de 5 minutos. No hay sondeos periódicos. |
| Publicados, vendidos, papelera | Filtros, orden y paginación en memoria; comparten la misma descarga. |
| Configurar carrusel | Reutiliza el inventario desde el primer render. Se preparan sus archivos de código después del primer render del panel. Conserva los cuatro ciclos y la exclusión mutua. |
| Editar vehículo | Reutiliza una fila completa, autenticada y vigente. Una URL directa sin esa caché descarga el detalle. |
| Alta de vehículo | El formulario se monta al abrirlo; plegarlo conserva el borrador. |
| Guardar ficha | Valida, sube únicamente archivos pendientes y confirma la escritura antes de anunciar éxito. La lista se revalida después. |
| Abrir fotos | La galería está disponible con el inventario; abrirla no consulta Neon. Se conservan la carga diferida de miniaturas y la preparación de fotos vecinas. |
| Abrir y mover recorte | Usa la imagen de vista previa. Los controles no esperan la lectura de respaldo por CORS. |
| Aplicar recorte | Prepara el archivo editable, exporta y guarda. La actualización rápida modifica únicamente esa foto, comprueba la URL original y conserva su historial. La galería permanece abierta aunque la fila cambie de página. |
| Subir fotos | Un worker local procesa una foto por vez en navegadores compatibles; máximo 1600 px y miniatura de 640 px. Hasta tres subidas concurrentes. Fallback con encoder asíncrono; no se copia el archivo original grande a base64. |
| Vender, eliminar, restaurar, vaciar | Mantiene confirmaciones, estados ocupados e invalidación tras la escritura. La limpieza durable de R2 continúa en segundo plano. |
| Asignar propietarios | Cola por sección y precio descendente; una asignación confirmada por vez. |
| Cotización y guía comercial | Reutiliza sus cachés existentes. Guardar requiere confirmación del servidor; no se anuncian éxitos anticipados. |
| Actividad e informes | Reutiliza los datos administrativos vigentes. La carga del informe externo depende del proveedor del iframe. |
| Voz e IA administrativas | Conserva la captura y el procesamiento asíncrono; los tiempos de transcripción dependen del proveedor. |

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

La prueba SQL de historial y concurrencia está disponible en la suite de base de
datos; no se ejecutó porque no hay `TEST_DATABASE_URL` configurada. El chequeo de
entorno detecta que las credenciales administrativas locales no cumplen la longitud
mínima exigida.
