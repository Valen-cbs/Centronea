# Modelos y consumo de CentroAI

En **Admin → CentroAI → Modelos y consumo**, elegí primero los modelos **Mediano** y **Potente**. Los selectores agrupan por proveedor los IDs descubiertos y compatibles con las tareas asignadas. En Gemini se habilitan las familias de texto Flash y Pro y los modelos de transcripción, con exclusiones para modelos especializados o pendientes de validar. **Dictado y perfiles de respaldo** reúne los perfiles especializados. En **Asignación por tarea** podés cambiar el perfil principal y el orden de los respaldos.

Al abrir la sección, cada instancia del servidor consulta los directorios autenticados de Gemini y Groq si todavía no tiene una lista en memoria. **Buscar modelos nuevos** vuelve a consultar ambos proveedores. La fecha corresponde a la última consulta exitosa. Si falla un proveedor, se indica el fallo y se conserva su última lista para referencia. La política guardada persiste entre reinicios.

**Guardar cambios** verifica las combinaciones nuevas con entradas sintéticas. Si la prueba falla, la pantalla identifica el modelo y la tarea, y mantiene el borrador para reintentar. Si otra sesión publicó cambios mientras editabas, podés descartar el borrador y cargar la versión activa. **Restaurar versión anterior** intercambia las dos últimas configuraciones.

El sonido que reproduce las respuestas conserva su servicio de síntesis. La política distingue el dictado remoto del navegador, la respuesta de chat por voz, el dictado administrativo y el borrador que interpreta ese audio. Los clientes previos siguen usando la ruta escrita o el dictado público cuando omiten el modo. El dictado administrativo requiere el JWT. La promoción de un modelo requiere una prueba técnica. Casos reales de español rioplatense, cifras, moneda y campos que deben conservarse sirven para comparar precisión antes de migrar una ruta importante.

## Precisión del dictado de vehículos

El administrador graba primero y revisa el texto antes de enviarlo a la ficha. Las pausas se conservan en el mismo audio. El navegador lo envía cuando el administrador finaliza el dictado o confirma el tramo guardado al alcanzar el límite de dos minutos. La política puede usar un respaldo ante un fallo o baja confianza. El perfil **Dictado** viene con Whisper Large V3 Turbo y puede usarse tanto en el chat como en el admin.

Whisper Large V3 es el primer candidato para comparar con Turbo porque ambos usan el adaptador de Groq y la misma clave. Groq publica USD 0,111 por hora para V3 y USD 0,04 para Turbo. Cien audios de treinta segundos cuestan aproximadamente USD 0,093 y USD 0,033 respectivamente, por modelo e intento. El mínimo facturado es de diez segundos por solicitud. Las tasas de error publicadas son generales. Para elegir, comparar las mismas grabaciones de alta y edición y registrar especialmente errores en versión, año, kilometraje, negación, importe y moneda. [Precios y métricas de Groq](https://console.groq.com/docs/speech-to-text)

## Diseño y despliegue

`AiProviderAdapter` adapta el listado, la creación de un modelo para AI SDK y la transcripción. `AiPolicy` representa los perfiles y la cadena ordenada por `AiWorkflow`. `modelsFor` elimina modelos repetidos por proveedor e ID. Las rutas consultan la política mediante `getRuntimeAiPolicy`, que conserva la última lectura y usa caché de 20 segundos por instancia. Durante una falla de Neon se usa la última política conocida o la configuración inicial. El descubrimiento en vivo sucede desde el admin y al validar un cambio. Cada directorio permanece en memoria hasta la siguiente actualización manual o el reinicio de la instancia.

Aplicar `014_ai_provider_policy.sql` en Neon antes de desplegar. El estado inicial conserva Gemini 3.5 Flash-Lite, Gemini 3.6 Flash, las prioridades anteriores de Groq y el respaldo heredado de OCR. Si un ID guardado queda fuera del directorio elegible, la pantalla lo indica debajo del selector. Para cambios futuros, preferir modelos con ID estable. Los IDs terminados en `-latest` son alias del proveedor.

El cron diario existente intenta una revisión de catálogo los lunes a las 07:00 ART cuando la opción está activa. **Analizar catálogo** permite ejecutarla a demanda. Se reserva y guarda a lo sumo un informe por día; se devuelve el informe anterior si otro análisis sigue en curso. El código detecta fichas sin descripción, con pocas fotos o antiguas. La IA puede proponer próximos pasos sobre esas observaciones, con un máximo de dos intentos. El informe es privado y las sugerencias requieren intervención del administrador. Si los modelos no responden se muestran las reglas calculadas en base de datos.

## Consultas frecuentes

La migración `018_chat_preset_replies.sql` guarda los textos de las sugerencias iniciales en `configuracion`, bajo la clave `agent_chat_replies`. El servidor los lee con una caché de hasta dos minutos. El contenido se puede ajustar en Neon usando esa clave. El listado de stock, los precios y la financiación publicada de cada unidad salen del catálogo vigente.

Las sugerencias respondidas por esta vía no generan intentos en `ai_usage_events`. El historial de chat identifica las respuestas como `preset:*` o `catalog:stock`. Las consultas abiertas, las repreguntas y los mensajes que necesitan conservar contexto pasan por los perfiles de chat habituales.

## Medición

`ai_usage_events` guarda un evento por intento con función, modelo configurado, estado, código HTTP cuando existe, duración, primer fragmento, tokens y duración de audio si el proveedor los informa. Los intentos de validación también usan cuota y se registran. La vista `ai_usage_daily` agrega por fecha argentina, función, proveedor, modelo, estado y código. Los valores sin medición quedan en `NULL`. El admin lee hasta 500 grupos recientes de los últimos 30 días. El mantenimiento diario elimina eventos de más de 90 días por tandas. Se registran métricas y se omite el contenido de conversaciones, audios, imágenes y prompts. La facturación oficial se consulta en los paneles de Google AI Studio y Groq.

## Variables de Vercel

| Variable | Decisión |
| --- | --- |
| `GOOGLE_GENERATIVE_AI_API_KEY`, `GROQ_API_KEY` | Conservar como secretos. Son credenciales del proveedor. |
| Variables de modelos y profundidad de Gemini/Groq | Retirar después de desplegar la nueva política. El código y `.env.example` ya prescinden de ellas. |
| `DATABASE_URL_UNPOOLED` | La aplicación, las verificaciones y el script de migraciones de este repositorio no la usan. Confirmar usos externos antes de quitar sus entradas de Production, Development y Preview. Si Neon las administra, revisar la integración y comprobar que `DATABASE_URL` siga conectada. |
| `DATABASE_URL` | Se usa en runtime y migraciones. Las entradas por rama de Preview apuntan potencialmente a bases distintas. Retirar una entrada de Preview sólo si se dejó de usar ese entorno. |
| `CRON_SECRET` | Conservar en Production. Autentica el mantenimiento diario. |
| `VERCEL_ANALYTICS_TOKEN`, `VERCEL_ANALYTICS_PROJECT_ID` | Conservar. El panel administrativo los usa para consultar estadísticas. |

## UML

- [Clases y dependencias](uml/svg/clases-centroai.svg)
- [Activar política de modelos](uml/svg/uc-19-politica-ia.svg)
