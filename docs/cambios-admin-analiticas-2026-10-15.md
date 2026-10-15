# Cambios del administrador y analíticas — 15 de octubre de 2026

Este documento registra el trabajo hecho hoy en el panel de Centronea, la actualización del inventario y la integración con Vercel Analytics y Google Analytics 4. La implementación de código descrita aquí está en el árbol de trabajo local. Miguel confirmó que las nuevas variables de entorno de Vercel ya fueron desplegadas a producción; no se inició desde este trabajo un despliegue de código.

## 1. Inicio real del administrador

1. Se cambió el estado inicial de `/admin` para mostrar **Inicio**, en lugar de abrir directamente Publicados. La navegación a un formulario nuevo continúa entrando en Publicados con el formulario abierto.
2. Se agregó un resumen de inventario con Vehículos cargados, Autos publicados, Autos vendidos y En papelera. El servidor consulta los conteos de la tabla completa, sin depender de los filtros, la página visible o la carga de fotos.
3. La clasificación mantiene los estados mutuamente excluyentes: los registros en papelera se cuentan en papelera; los vendidos no se cuentan como publicados.
4. Se agregó la cotización de referencia que ya administra Centronea mediante ConfigContext y accesos directos a Carrusel, CentroAI e Informes.
5. Se mantuvo el catálogo publicado y sus controles existentes; Inicio es una vista nueva del panel, no un reemplazo de las secciones del inventario.

## 2. Navegación, formularios y tema

1. Se agregó Inicio a la navegación del administrador.
2. Se incorporó la acción de volver en Publicados, Vendidos y Papelera para regresar al Inicio, siguiendo el patrón de las herramientas administrativas existentes.
3. Se hizo redimensionable el campo Descripción con un control manual que permite adaptar su alto al contenido en escritorio y móvil.
4. Se agregó el control claro/oscuro al encabezado de Inicio, junto a Nuevo vehículo. Usa la preferencia compartida del sitio y no aparece en las otras secciones.
5. El encabezado de Inicio alinea el título, el botón de tema y Nuevo vehículo en una fila compacta también en móvil. En Publicados, Vendidos y Papelera se alinean Panel, Volver y Nuevo vehículo; en pantallas de hasta 360 px, Volver conserva su flecha en un botón accesible sólo con icono para evitar truncar el título. La tarjeta Cotización del dólar comparte el ancho y la altura de fila con Accesos rápidos en escritorio. Bajo 640 px se redujeron padding, tipografía secundaria, miniaturas y altura de las tarjetas de inventario y analíticas para aprovechar mejor el espacio de teléfono.

## 3. Actualización rápida del inventario

1. `carService` emite una señal local después de confirmar cada mutación administrativa: alta, edición, papelera, restauración, venta, retorno a publicados, eliminación definitiva y vaciado de papelera.
2. `useAdminAutos` escucha las señales mientras la vista de inventario está activa. Retira de inmediato de la lista la fila que dejó de pertenecer a esa vista y solicita una reconsulta para reconciliar el resultado, los filtros y los totales.
3. `useVehiclesQuery` identifica cada petición. Una respuesta antigua no puede reemplazar el resultado de una revalidación posterior. Las vistas administrativas que no están abiertas no hacen consultas de inventario.
4. `AdminHome` vuelve a consultar los conteos cuando recibe una mutación o cuando la ventana recupera el foco. Las pestañas abiertas en el mismo navegador usan `storage` para avisarse entre sí; la señal contiene el tipo de acción y el ID, no datos del auto ni credenciales.
5. No se agregó sincronización por sondeo ni cron. Al regresar al panel o cambiar de sección se recuperan cambios hechos desde otro dispositivo.
6. La limpieza de fotos en R2 queda respaldada por la outbox existente. `waitUntil` permite que la limpieza continúe después de devolver la respuesta, y los fallos conservan el reintento durable sin demorar la confirmación de la mutación administrativa.

## 4. Integración y diseño de Vercel Analytics

1. Se habilitó una consulta administrativa de analíticas en el servidor y se reutilizó la ruta ya existente `/api/config`; no se creó otra función bajo `api/`.
2. La consulta de período usa `VERCEL_ANALYTICS_TOKEN`, `VERCEL_ANALYTICS_PROJECT_ID` y, para proyectos de equipo, `VERCEL_ANALYTICS_TEAM_ID`. El token se conserva sólo en el servidor. `VITE_VERCEL_ANALYTICS_URL` es únicamente un enlace público al panel de Vercel; no es una credencial.
3. En Inicio, Vercel aparece primero y seleccionado al entrar. Google Analytics aparece como segunda fuente. Las tarjetas comparan cada proveedor por separado y no suman métricas que tienen definiciones distintas.
4. Las pestañas pueden reordenarse con mouse, teclado o gestos táctiles. Se usa una zona de arrastre dedicada con captura de puntero y `touch-action: none`, mientras el resto de la pestaña sigue seleccionando la fuente sin interferir con el desplazamiento vertical. El orden se guarda en `localStorage` (`centronea_admin_analytics_order_v1`) para conservar la preferencia en ese navegador. Se retiró la instrucción visible de arrastre.
5. El gráfico de barras fue reemplazado por una línea con área tenue, puntos seleccionables y control de agrupación diaria, semanal o mensual. La interfaz agrupa los datos diarios disponibles en la ventana que entrega el proveedor; para las vistas semanal y mensual de visitantes el valor es la suma de visitantes únicos diarios y no una deduplicación de personas distintas entre días. En Google Analytics la serie representa páginas vistas, agrupadas con el mismo control. El detalle por páginas y países se mantiene al seleccionar un día.
6. Los totales de visitantes/usuarios y páginas vistas se presentan en dos columnas centradas, con sus cifras alineadas bajo cada etiqueta. Cuando la fuente responde correctamente no se muestra una insignia de conexión; sólo aparece un mensaje textual si aún hay que conectar la fuente o si no hay conexión.
7. En el detalle diario, las rutas `/auto/:id` se agrupan dentro de una fila plegable **Fichas de vehículos**. El resumen muestra cuántas fichas tuvieron actividad y sus páginas vistas acumuladas; al expandir se conserva cada ficha con sus datos. No se suman sus visitantes en un total porque una persona puede visitar más de una ficha. El endpoint existente admite hasta 100 rutas para esta agrupación y los países conservan el límite de 10.
8. Se quitaron las líneas de ayuda de “Últimos 30 días completos · cada fuente se consulta por separado” y “Arrastrá las fuentes para cambiar el orden”.
9. Se filtran las vistas de `/admin` y `/login` del envío automático de pageviews del SDK. El panel no crea, envía ni consulta eventos personalizados de clics o secciones.
10. Las lecturas administrativas requieren JWT y responden con `Cache-Control: private, no-store`. El servicio conserva deduplicación en memoria por hasta 120 segundos para evitar repetir consultas idénticas, sin sondeo periódico.

## 5. Corrección del rango diario de Vercel

1. Al revisar los datos reales, el gráfico mostraba 19 visitantes el 14/10/2026, mientras que el detalle de rutas y países mostraba 2 para esa misma fecha.
2. Se consultó directamente el contrato de Vercel para comparar `by=day`, `by=requestPath` y `by=country`, usando rangos de fecha equivalentes.
3. La causa estaba en `analyticsDayParams`: el detalle enviaba `since=YYYY-MM-DD&until=YYYY-MM-DD`. Para las agrupaciones por ruta o país, Vercel interpretaba esos valores como una ventana que terminaba una hora después de la medianoche. La agrupación `day` sí devolvía el día completo.
4. Se corrigió el detalle para enviar el rango UTC explícito: `since=YYYY-MM-DDT00:00:00.000Z` y `until=YYYY-MM-DDT23:59:59.999Z`. Vercel redondea ese límite final al comienzo del día siguiente, por lo que rutas y países abarcan el mismo día completo que la serie.
5. Se repitió la consulta real tras el cambio: para el 14/10/2026 el gráfico diario y el país Argentina informaron 19 visitantes y 44 páginas vistas. La lista de páginas mostró Inicio con 19 visitantes y 35 páginas vistas, además de las fichas y rutas con actividad.
6. Se agregó una prueba de regresión que exige ambos límites UTC completos y comprueba que el detalle diario consulta sólo los dos desgloses usados por la interfaz.

## 6. Google Analytics 4

1. Se preparó una consulta del servidor con las credenciales de una cuenta de servicio y el alcance de sólo lectura `analytics.readonly`.
2. Se requieren `GA4_PROPERTY_ID` numérico, `GA4_CLIENT_EMAIL` y `GA4_PRIVATE_KEY`; el ID de medición `G-...` no sustituye el ID de propiedad de Analytics Data API.
3. El informe devuelve usuarios, páginas vistas y actividad diaria. El panel deja los valores en guiones cuando faltan credenciales y no los convierte en ceros.
4. El enlace opcional `VITE_GA4_DASHBOARD_URL` abre el informe de GA4. Las credenciales de Google tampoco llevan prefijo `VITE_`.

## 7. Configuración de entorno y operación de Vercel

1. Se documentaron las variables en `.env.example` con valores vacíos. El archivo `.env` local con secretos permanece ignorado por Git y no se copia a la interfaz del navegador.
2. En Vercel, las credenciales de lectura y los identificadores se configuran en **Project Settings → Environment Variables**, restringiendo el token a la función del servidor.
3. Miguel confirmó que el deployment que incorpora las nuevas variables de entorno ya está en producción.
4. La corrección del rango horario y la limpieza de métricas personalizadas documentadas en las secciones 4 y 5 son cambios de código de este árbol local. Para que la versión desplegada los use, hay que publicar un deployment con estos cambios de código; esta tarea no lo inició.
5. Para comprobar la integración tras ese deployment: iniciar sesión en `/login`, abrir Inicio, comprobar que Vercel figure conectado, seleccionar una fecha con actividad y contrastar visitantes y páginas vistas con el panel de Web Analytics de Vercel para esa fecha.

## 8. Cambios de alcance retirados

Durante la revisión se quitaron del alcance del panel las métricas y el seguimiento de interacciones personalizadas. Se eliminaron el componente global que enviaba eventos, sus marcas en secciones de las páginas, las consultas a `events/aggregate`, las tarjetas de Clics y Secciones visitadas y sus mensajes asociados. Se conservaron el pageview automático de Vercel, el gráfico diario y los desgloses de páginas y países.

También se quitaron del Inicio los textos complementarios sobre los registros eliminados definitivamente y sobre el desglose geográfico.

## 9. Archivos principales

- `src/pages/AdminPanel.jsx`: vista inicial, transiciones de navegación y activación diferida de consultas.
- `src/components/admin/AdminHome.jsx`, `AdminAnalyticsDayDetails.jsx`, `AdminAnalyticsTabs.jsx` y `admin-home.css`: Inicio, cifras, gráfico de línea con agrupación de períodos, detalle plegable, tarjetas y orden persistente de fuentes.
- `src/components/admin/AdminHeader.jsx` y `admin.css`: navegación, tema y distribución responsive del encabezado.
- `api/_repositories/autosRepository.js`: conteos generales del inventario.
- `api/_services/adminAnalyticsService.js`: consultas Vercel/GA4, caché breve y rangos UTC del desglose diario.
- `api/config.js`: vistas administrativas protegidas sobre la ruta existente.
- `src/services/adminInventoryEvents.js`, `src/services/carService.js`, `src/hooks/useAdminAutos.js` y `src/hooks/useVehiclesQuery.js`: avisos de mutaciones y actualización del inventario.
- `api/_services/autoService.js`: limpieza asíncrona de fotos respaldada por la outbox.
- `src/components/admin/CarFieldsGrid.jsx`: tamaño manual de Descripción.
- `tests/api/adminAnalyticsService.test.js`, `tests/api/adminOverviewRoute.test.js`, `tests/hooks/useAdminAutos.test.jsx`, `tests/ui/adminHome.test.jsx` y pruebas asociadas: validación de API, inventario y UI.
- `docs/admin-home.md`: operación y conexión de integraciones.

## 10. Verificación realizada

- Suite completa: `npm test`.
- Tipos: `npm run check:types`.
- Lint sin advertencias: `npm run lint`.
- Presupuesto de bundle: `npm run check:performance`.
- Variables de producción: `npm run check:production-env`.
- Prueba manual en el panel local a ancho de escritorio y móvil, además de lectura GET del API de Vercel para comparar el día seleccionado.

Resultado tras los últimos cambios: 836 pruebas pasaron y 4 quedaron omitidas; tipos, lint, bundle y entorno de producción también pasaron. El bundle inicial quedó en 382.756 bytes de JavaScript (123.101 bytes gzip). Se revisó visualmente el panel local a 710 px, 360 px y 320 px, verificando que no haya desborde horizontal; también se comprobaron en navegador los datos semanales y el agrupamiento plegable de fichas.
