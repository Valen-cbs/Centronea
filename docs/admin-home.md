# Inicio del administrador

Después de iniciar sesión en `/login`, `/admin` muestra el resumen general. El panel precarga el inventario privado completo con fotos si hay una sesión válida. Las secciones Publicados, Vendidos y Papelera comparten esa lectura. Nuevo vehículo está en la cabecera. [Realización de inventario](uml/svg/uc-04-inventario.svg) · [Realización de analíticas](uml/svg/uc-15-analiticas.svg)

Los indicadores cuentan toda la tabla, independientemente de la búsqueda o la página del inventario. Papelera tiene prioridad sobre vendido para evitar duplicados. El total incluye los registros conservados; no representa un histórico de vehículos eliminados definitivamente. La cotización es la referencia manual configurada por la agencia, compartida con el catálogo.

## Conectar las analíticas reales

Las integraciones consultan los últimos 30 días completos. El inventario carga independientemente de los proveedores. Las fuentes no se suman: sus definiciones y zonas horarias pueden diferir.

### Google Analytics 4

1. Habilitar **Google Analytics Data API** en un proyecto de Google Cloud y crear una cuenta de servicio.
2. En Administración de GA4 → Gestión de accesos a la propiedad, agregar el correo de esa cuenta con rol **Lector**.
3. Configurar en `.env` local (o en Vercel cuando se decida desplegar):
   - `GA4_PROPERTY_ID`: ID numérico de la propiedad. El ID de medición `G-NZNFY6SJY9` no sirve para leer informes.
   - `GA4_CLIENT_EMAIL`: correo de la cuenta de servicio.
   - `GA4_PRIVATE_KEY`: clave privada PEM del JSON de la cuenta. Se admiten saltos de línea escapados como `\n`.
4. Opcional: `VITE_GA4_DASHBOARD_URL` con el enlace al informe de la propiedad.

La API usa OAuth con el alcance `analytics.readonly` y devuelve usuarios totales, páginas vistas y la serie diaria de páginas vistas. Las fechas se interpretan en la zona horaria de la propiedad.

Referencia: [Google Analytics Data API](https://developers.google.com/analytics/devguides/reporting/data/v1).

### Vercel Analytics

1. Habilitar **Web Analytics** en el proyecto de Centronea.
2. Crear un token de acceso con permiso de lectura del proyecto y configurar:
   - `VERCEL_ANALYTICS_TOKEN`: token privado.
   - `VERCEL_ANALYTICS_PROJECT_ID`: ID o nombre del proyecto.
   - `VERCEL_ANALYTICS_TEAM_ID`: ID del equipo, sólo si el proyecto pertenece a un equipo.
3. Opcional: `VITE_VERCEL_ANALYTICS_URL` con el enlace `https://vercel.com/equipo/proyecto/analytics`.

La API consulta tráfico de producción en UTC. El gráfico de línea permite agrupar la serie por día, semana o mes dentro de la ventana disponible. En los períodos semanales y mensuales, “visitantes diarios acumulados” suma los visitantes únicos reportados para cada día; no representa personas distintas deduplicadas en toda la semana o mes. Al elegir un día se consultan las páginas y los países con más actividad. Los visitantes totales del período se calculan con una consulta independiente agrupada por entorno, no sumando visitantes diarios.

El panel usa las métricas de visitas de Vercel: visitantes, páginas vistas, rutas y países. El SDK automático omite las vistas de `/admin` y `/login`; el panel no envía ni consulta eventos personalizados de interacción.

Referencias: [Web Analytics API](https://vercel.com/docs/analytics/web-analytics-api).

## Operación y seguridad

Reiniciar el servidor local tras cambiar variables. Las claves privadas permanecen en el servidor: **nunca usar prefijo `VITE_` en tokens ni claves**. Si no hay credenciales, el panel indica «Por conectar» y muestra guiones. Si falla un proveedor, indica «Sin conexión» sin ocultar los vehículos ni la cotización.

El inicio calcula el inventario desde la misma respuesta privada de `/api/autos` que alimenta los listados. `/api/config?scope=admin&view=overview` sirve de respaldo si la respuesta no trae un conjunto completo con propietarios. Los informes usan `view=analytics` para el período y `view=analytics-day&date=YYYY-MM-DD` para el día elegido. Las consultas administrativas usan JWT y `private, no-store`. Las analíticas se deduplican y conservan hasta dos minutos en memoria del servidor.

## Actualización del inventario y tema

La lectura privada es válida durante cinco minutos. Luego sus datos se pueden mostrar desde RAM mientras se revalidan, hasta el fin de la sesión de doce horas. Inicio, listados y «Asignar propietarios» comparten la lectura en curso. Si el conjunto es parcial, se pide la sección correspondiente. La edición puede reutilizar y revalidar una fila de inventario con revisión, propietario, historial y fotos suficientes. Cada edición envía la revisión con la que se empezó el borrador, de modo que el servidor detecte cambios concurrentes.

`carService` emite la señal de inventario después de confirmar el alta, edición, recorte, asignación de propietario, cambios de estado o borrado. La sección abierta aplica el cambio local que puede determinar y revalida en segundo plano. La generación de caché protege la vista de respuestas que comenzaron antes de invalidarla. Los fallos de reconsulta se muestran como tales. [Secuencia del recorte](uml/svg/uc-06-recorte.svg) · [Secuencia de asignación de propietario](uml/svg/uc-07-propietario.svg)

El inicio reconsulta sus indicadores al recibir la señal y al recuperar el foco. La señal que llega a otras pestañas mediante `storage` contiene la acción y el ID cuando corresponde. Los cambios desde otro dispositivo los recoge una lectura posterior.

Altas, fichas y recortes muestran el guardado en curso antes de la respuesta de la API y permiten seguir navegando. El aviso de éxito se emite tras verificar el recibo de la escritura. Si falla un alta o edición, el borrador con sus fotos se recupera en la misma pestaña. Si falla un recorte desde la galería, vuelve la imagen anterior. La limpieza de fotos utiliza la outbox y `waitUntil`. Las métricas de visitas conservan su propio período y caché. [Secuencia del guardado](uml/svg/uc-05-guardar-vehiculo.svg)

El botón de sol/luna sólo aparece en Inicio, junto a Nuevo vehículo. Usa el mismo `ThemeContext` y la misma preferencia persistente que el inicio público. En móvil las acciones tienen su propia fila para conservar espacio y objetivos táctiles de 40px.

Vercel aparece primero y seleccionado por defecto. Cada pestaña tiene una zona de arrastre que funciona con mouse o dedo; el resto de la pestaña cambia la fuente activa. El gesto vertical de la página queda libre fuera de esa zona. El orden se guarda en `localStorage` (`centronea_admin_analytics_order_v1`) y se restaura al volver o recargar, mostrando la fuente prioritaria. Con teclado se puede reordenar usando Alt+flecha izquierda/derecha. La preferencia pertenece al navegador y no genera escrituras ni consultas al servidor.

En el detalle de un día, todas las rutas `/auto/:id` aparecen bajo una fila plegable “Fichas de vehículos”. El resumen incluye la cantidad de fichas y el total de páginas vistas; al expandir se ven los datos de cada ficha. No se suma el número de visitantes del grupo porque una misma persona puede navegar varias fichas.
