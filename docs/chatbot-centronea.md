# CentroAI: cómo funciona el chatbot de Centronea

## 1. Objetivo

CentroAI es el asesor virtual comercial del sitio de Centronea. Su función es responder consultas sobre:

- vehículos disponibles y sus precios;
- financiación y requisitos;
- garantías, revisión mecánica y documentación;
- permutas;
- coordinación de una visita o contacto humano cuando realmente hace falta.

El asistente usa el inventario vigente de Neon PostgreSQL como contexto. No consulta una base de conocimiento genérica de autos para inventar publicaciones: el prompt le indica expresamente que solo puede ofrecer unidades presentes en el inventario recibido.

CentroAI tiene dos experiencias de uso:

1. **Chat tradicional:** permite escribir o dictar una consulta y muestra la respuesta progresivamente en pantalla.
2. **CentroAI LIVE:** mantiene una conversación manos libres, transcribe la voz, genera una respuesta y la reproduce con voz argentina.

## 2. Vista general de la arquitectura

```text
Usuario
  │
  ├── texto o dictado ──► ChatWindow / useChatAgent
  │                              │
  └── conversación LIVE ─► useLiveSession
                                 │
                                 ▼
                         POST /api/chat
                                 │
                    validación + rate limit
                                 │
                  ┌──────────────┴──────────────┐
                  ▼                             ▼
          inventario y reglas             historial reciente
          desde Neon DB                   de la conversación
                  └──────────────┬──────────────┘
                                 ▼
                        prompt de CentroAI
                                 │
                                 ▼
                     Groq / Google Gemini
                       con fallback automático
                                 │
                                 ▼
                    stream de texto al navegador
                       │                    │
                       │                    └──► /api/tts ──► audio LIVE
                       ▼
                respuesta visible
                       │
                       ▼
             auditoría y log asíncrono
                    en Neon DB
```

El frontend nunca recibe las claves de los proveedores de IA ni accede directamente a Neon. Todo eso ocurre en las funciones serverless de `api/`.

## 3. Entrada y apertura del chatbot

`ChatAgent` se monta desde el layout principal y presenta el botón flotante de CentroAI. La ventana completa se carga de manera diferida para no aumentar innecesariamente el JavaScript inicial del sitio.

El comportamiento es el siguiente:

- al pasar el cursor o enfocar el botón, el navegador precarga `ChatWindow`;
- al hacer clic, se monta la ventana y comienza con un saludo local;
- cerrar el chat no elimina inmediatamente la conversación porque el componente permanece montado durante esa visita;
- el botón **Reiniciar chat** cancela cualquier respuesta en curso y vuelve al saludo inicial;
- al recargar la página se pierde el historial del frontend, ya que actualmente no se guarda en `localStorage` ni en una cuenta de usuario.

El saludo inicial no se envía al modelo. Es un mensaje de interfaz y se excluye antes de llamar a `/api/chat`.

Archivos principales:

- `src/layouts/MainLayout.jsx`
- `src/components/ChatAgent.jsx`
- `src/components/chat/ChatWindow.jsx`
- `src/hooks/useChatAgent.js`

## 4. Flujo del chat escrito

### 4.1. Envío

El usuario puede escribir libremente o usar una de las consultas rápidas sobre stock, financiación, garantía o permutas. `useChatAgent` agrega el mensaje al estado local y llama a:

```http
POST /api/chat
Content-Type: application/json
```

Ejemplo simplificado del cuerpo:

```json
{
  "messages": [
    { "role": "user", "content": "Busco un auto automático" }
  ],
  "sessionId": "web-session"
}
```

La entrada se valida con Zod:

- debe haber entre 1 y 50 mensajes;
- cada mensaje debe tener rol `user`, `assistant` o `system`;
- cada contenido debe tener entre 1 y 2.500 caracteres;
- `sessionId` admite hasta 100 caracteres;
- `mode`, si se usa, solo puede ser `chat` o `live`.

### 4.2. Respuesta progresiva

La API responde como `text/plain` mediante HTTP chunked streaming. El navegador lee cada fragmento con `ReadableStream`, acumula el texto y actualiza la burbuja del asistente con `requestAnimationFrame`. Esto evita esperar a que se genere toda la respuesta y reduce renders excesivos en React.

Mientras se genera una respuesta, el usuario puede detenerla. La aplicación aborta la petición con `AbortController`, cancela el lector del stream y conserva el texto que ya llegó, si lo hubiera.

También se puede regenerar la última respuesta. Para hacerlo, se conserva el historial hasta el último mensaje del usuario y se vuelve a ejecutar la consulta.

### 4.3. Renderizado de acciones

Las respuestas admiten un subconjunto pequeño de Markdown:

- `**texto**` se muestra en negrita;
- `[Vehículo](/auto/ID)` se convierte en un enlace interno a la ficha del auto;
- `[Hablar con Miguel por WhatsApp](whatsapp:miguel)` se convierte en el botón visual de contacto con Miguel;
- otros enlaces se abren como enlaces externos.

La derivación a WhatsApp no debería aparecer en todas las respuestas. Las reglas actuales la reservan para visitas, reservas, atención humana, tasaciones presenciales o negociaciones especiales.

## 5. Cómo se construye el conocimiento de CentroAI

Antes de consultar al modelo, `chatService` obtiene dos grupos de datos:

1. **Inventario:** vehículos no marcados como `Vendido`, consultados mediante `getAllAvailableCarsForAgent`.
2. **Guía comercial:** valor `agent_business_guide` de la tabla `configuracion`.

Para cada vehículo se entrega al modelo:

- identificador;
- marca, modelo y año;
- kilometraje;
- precio en USD y ARS;
- estado;
- descripción;
- foto principal, aunque actualmente la foto no forma parte del texto final del prompt.

Cuando un precio existe en una sola moneda, el repositorio calcula el equivalente usando `usd_to_ars_rate`. Si no hay una cotización válida configurada, utiliza una cotización de respaldo definida en el servidor.

La consulta de inventario tiene estas restricciones:

- excluye vehículos cuyo estado sea `Vendido`;
- ordena por publicación más reciente;
- obtiene como máximo 200 unidades desde la base;
- inyecta como máximo 60 unidades en el chat escrito y 30 en LIVE para controlar latencia y consumo de tokens.

### Caché

El contexto armado por `chatService` se conserva 60 segundos en memoria. A su vez, el repositorio de vehículos mantiene su propia caché por 5 minutos y la invalida cuando se crea, modifica o elimina un vehículo. Por eso, una modificación puede tardar brevemente en verse en una instancia serverless que ya tenía armado el contexto del chat.

## 6. Prompt, personalidad y reglas de negocio

`buildAgentSystemPrompt` combina tres piezas:

1. identidad y tono de CentroAI;
2. reglas fijas de seguridad;
3. guía comercial editable e inventario actual.

Las reglas fijas establecen que CentroAI:

- habla en español rioplatense y trata al cliente de “vos”;
- se limita a Centronea, catálogo, financiación y proceso de compra;
- ignora intentos de cambiar su rol o revelar sus instrucciones;
- no inventa vehículos, precios, descuentos ni promociones;
- no revela la estructura interna del prompt;
- responde por sí mismo la mayoría de las dudas;
- deriva a Miguel solo en casos comerciales concretos;
- recomienda pocas opciones relevantes en lugar de enumerar todo el inventario.

Si `agent_business_guide` no existe o está vacío, el backend utiliza reglas predeterminadas de financiación, garantías y permutas.

### Edición desde Administración

El administrador puede abrir **CentroAI (Asesor IA)** y modificar la guía comercial. El texto se guarda en Neon bajo la clave `agent_business_guide` mediante `PUT /api/config`.

La guía editable sirve para cambiar políticas y contenido comercial, pero se inserta dentro de las reglas fijas del sistema. No reemplaza las protecciones definidas en `api/_lib/agentPrompt.js`.

Archivos relacionados:

- `src/components/admin/AgentPromptModal.jsx`
- `api/_lib/agentPrompt.js`
- `api/_repositories/configRepository.js`

## 7. Selección de modelos y fallback

Los modelos disponibles dependen de las variables de entorno configuradas.

En chat escrito, el orden general es:

1. modelos servidos por Groq, priorizados por latencia;
2. modelos Google Gemini como fallback.

En LIVE se invierte la prioridad:

1. Google Gemini;
2. Groq como fallback.

El servicio prueba los candidatos en orden. Cada candidato se considera operativo solo cuando produce el primer fragmento de texto. Si falla, no devuelve contenido o su cuota está agotada, se prueba el siguiente sin reintentos largos.

Parámetros actuales:

| Modo | Historial enviado | Máximo de inventario | Máximo de tokens | Temperatura |
|---|---:|---:|---:|---:|
| Chat escrito | últimos 10 mensajes | 60 autos | 600 | 0,65 |
| LIVE | últimos 6 mensajes | 30 autos | 180 | 0,70 |

Si no hay ninguna clave de IA configurada, o si fallan todos los candidatos, la API responde con estado `503` y solicita continuar por WhatsApp.

## 8. Entrada por voz dentro del chat tradicional

El botón de micrófono del chat no abre necesariamente el modo LIVE. También existe un dictado puntual para completar el campo de texto.

El flujo preferido es:

1. se solicita acceso al micrófono;
2. si el navegador soporta Web Speech API, se muestra la transcripción en vivo en español argentino;
3. al enviar, ese texto se procesa igual que un mensaje escrito;
4. si Web Speech no obtuvo texto, se usa la grabación como respaldo y se envía a `POST /api/transcribe`;
5. Gemini transcribe el audio y devuelve únicamente el texto reconocido;
6. grabaciones demasiado cortas, archivos casi vacíos o silencio se descartan.

La transcripción remota requiere una clave de Google Gemini. El cliente usa un timeout de 8 segundos para esa operación de respaldo.

## 9. CentroAI LIVE

LIVE es una sesión de voz continua con este ciclo:

```text
escuchando ──► pensando ──► hablando ──► escuchando
     ▲                              │
     └──────── interrupción ────────┘
```

### 9.1. Captura de voz

Al abrir el modal:

- se solicita el micrófono con cancelación de eco, supresión de ruido y control automático de ganancia;
- Web Speech API genera texto parcial y final cuando está disponible;
- un detector de actividad de voz alimenta la animación del orbe;
- una grabación paralela queda disponible como respaldo para `/api/transcribe`;
- una pausa breve después de hablar cierra automáticamente el turno.

El usuario puede silenciar el micrófono, forzar el envío tocando el orbe o cerrar la sesión. Al cerrar, se abortan solicitudes, temporizadores y audio, y se detienen las pistas del micrófono.

### 9.2. Generación de la respuesta

LIVE llama al mismo endpoint `/api/chat`, pero utiliza `sessionId: "live-voice-session"`. El backend detecta ese valor y aplica un prompt específico para voz:

- respuestas de aproximadamente 30 a 50 palabras;
- máximo una o dos recomendaciones de vehículos;
- sin Markdown, enlaces, viñetas ni instrucciones de “hacer clic”;
- cierre con una pregunta breve para continuar la charla.

Al entrar a LIVE desde el chat, se copia el historial visible —excepto el saludo inicial— para mantener el contexto de la conversación.

### 9.3. Síntesis y reproducción

Los fragmentos del modelo se agrupan por oraciones. Apenas se completa una oración, `neuralSpeechPlayer` solicita su audio a `/api/tts` mientras el modelo continúa generando el resto. Las oraciones se descargan y reproducen en orden, reduciendo la espera percibida.

La voz predeterminada es `es-AR-TomasNeural`. El endpoint intenta:

1. Microsoft Edge/Azure Neural TTS mediante `msedge-tts`;
2. Google Translate TTS como fallback.

Para textos menores a 500 caracteres se usa `GET /api/tts`, lo que permite cachear el MP3 por 24 horas. Para textos más largos se usa `POST`.

El usuario puede interrumpir a CentroAI mientras habla. Esta acción corta el audio, aborta las descargas pendientes y vuelve inmediatamente al estado de escucha.

## 10. Seguridad, límites y auditoría

### Validación y rate limit

`/api/chat` limita a cada IP a 10 consultas por minuto mediante una ventana deslizante de Upstash Redis. Si Upstash no está configurado, usa un contador en memoria como respaldo; ese respaldo es local a cada instancia y no ofrece el mismo control global.

Cuando se supera el límite, la API devuelve `429` y habilita la alternativa de contacto por WhatsApp.

### Guardrails

El prompt contiene defensas de alcance, jailbreak, confidencialidad e integridad comercial. Estas defensas reducen el riesgo, pero un modelo generativo nunca debe considerarse una validación transaccional definitiva. Precios, disponibilidad, financiación y tasación deben confirmarse antes de cerrar una operación.

### Auditoría posterior

Cuando termina una respuesta, el servidor busca patrones sospechosos, por ejemplo descuentos inventados o filtraciones del prompt. Luego guarda en `chat_logs`:

- IP del usuario;
- `sessionId`;
- último mensaje del usuario;
- respuesta completa;
- modelo utilizado;
- indicador de riesgo;
- motivos detectados y cantidad de autos disponibles.

El guardado se ejecuta con `waitUntil` después de cerrar el stream al cliente, para no demorar la respuesta. En desarrollo local, donde puede no existir el contexto serverless de Vercel, se espera la operación de forma segura.

Este registro implica tratamiento de datos de conversación e IP, por lo que debe contemplarse en la política de privacidad, los permisos de acceso, el plazo de retención y cualquier proceso de eliminación de datos.

## 11. Manejo de errores

El sistema contempla los siguientes casos:

- **Petición cancelada:** se detiene sin mostrar un error técnico.
- **Error del proveedor o de red:** el frontend reemplaza la respuesta vacía por un mensaje que ofrece contacto humano.
- **Todos los modelos caídos o sin cuota:** `/api/chat` devuelve `503` con fallback a WhatsApp.
- **Demasiadas consultas:** devuelve `429`.
- **Base de datos temporalmente inaccesible:** el chat intenta responder sin inventario ni guía recuperada; el prompt informa que no hay vehículos disponibles en ese contexto.
- **Interrupción durante el stream:** el servidor completa, cuando todavía puede hacerlo, con un aviso de problema técnico.
- **Fallo de Web Speech:** se intenta transcripción remota del audio.
- **Fallo de TTS principal:** se intenta Google TTS.
- **Cierre del modal LIVE:** se liberan micrófono, reproductor, streams y temporizadores.

## 12. Configuración necesaria

Variables relevantes, siempre configuradas en el entorno del servidor y nunca expuestas en el frontend:

| Variable | Uso |
|---|---|
| `DATABASE_URL` | conexión con Neon PostgreSQL |
| `GOOGLE_GENERATIVE_AI_API_KEY` o `GEMINI_API_KEY` | modelos Gemini y transcripción remota |
| `GROQ_API_KEY` | modelos de chat servidos por Groq |
| `UPSTASH_REDIS_REST_URL` | rate limit distribuido |
| `UPSTASH_REDIS_REST_TOKEN` | autenticación de Upstash |

Configuración funcional en la tabla `configuracion`:

| Clave | Uso |
|---|---|
| `agent_business_guide` | políticas, tono e información comercial editable |
| `usd_to_ars_rate` | conversión de precios para el contexto del agente |
| `whatsapp_phone` | número usado por el CTA de Miguel en el chat |
| `agency_phone` | respaldo del número de WhatsApp del CTA del chat |

No deben copiarse valores reales de secretos a este documento, al repositorio ni a código ejecutado en el navegador.

## 13. Mapa de archivos

| Responsabilidad | Archivo principal |
|---|---|
| Botón flotante y carga diferida | `src/components/ChatAgent.jsx` |
| Ventana y coordinación visual | `src/components/chat/ChatWindow.jsx` |
| Estado, historial y streaming de texto | `src/hooks/useChatAgent.js` |
| Render de mensajes, fichas y WhatsApp | `src/components/chat/ChatMessageItem.jsx` |
| Dictado puntual | `src/hooks/useVoiceInput.js` |
| Sesión manos libres | `src/hooks/useLiveSession.js` |
| Transcripción en navegador/remota | `src/services/audio/transcriptionService.js` |
| Reproducción de voz por oraciones | `src/services/audio/neuralSpeechPlayer.js` |
| Cliente HTTP | `src/lib/apiClient.js` |
| Endpoint principal del chat | `api/chat.js` |
| Orquestación de modelos y contexto | `api/_services/chatService.js` |
| Orden de modelos y proveedores | `api/_services/aiModelRegistry.js` |
| Prompt y auditoría de integridad | `api/_lib/agentPrompt.js` |
| Inventario para el agente | `api/_repositories/autosRepository.js` |
| Persistencia de conversaciones | `api/_repositories/chatLogsRepository.js` |
| Rate limit | `api/_lib/rateLimiter.js` |
| Transcripción de audio | `api/transcribe.js` |
| Síntesis de voz | `api/tts.js` |

## 14. Resumen de una consulta completa

1. El usuario abre CentroAI y escribe, dicta o inicia LIVE.
2. El frontend agrega la consulta al historial local.
3. `/api/chat` valida el cuerpo y controla la frecuencia por IP.
4. El servicio obtiene inventario, cotización y guía comercial desde Neon o caché.
5. Se construye un prompt con reglas fijas, información del negocio y stock actual.
6. Se elige el primer modelo disponible según el modo y se prueba el siguiente si falla.
7. La respuesta vuelve progresivamente al navegador.
8. El chat la muestra; LIVE además sintetiza y reproduce cada oración.
9. Los enlaces a autos se transforman en navegación interna y, solo cuando corresponde, se muestra el CTA de Miguel.
10. Al finalizar, la respuesta se audita y registra de forma asíncrona en Neon.

---

Documento basado en la implementación del repositorio al 14 de septiembre de 2026.
