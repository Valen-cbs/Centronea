> Referencia histórica. Los contratos técnicos actuales y las correcciones del 18/09/2026 se documentan en [arquitectura.md](arquitectura.md) y [refactorizacion-2026-09-18.md](refactorizacion-2026-09-18.md). El esquema SQL vigente está en [esquema-verificado.sql](esquema-verificado.sql).

# Especificaciones y Requisitos del Proyecto Centronea

Este documento detalla el análisis exhaustivo del proyecto **Centronea** (versión 2.0+), abarcando sus requerimientos de negocio, funcionales, no funcionales, de experiencia de usuario (UX/UI) y lineamientos arquitectónicos.

---

## 1. Visión y Propósito del Negocio
**Centronea** es una plataforma digital avanzada para una concesionaria de vehículos. Su objetivo principal es modernizar la exhibición del inventario, optimizar la gestión interna del stock y revolucionar la atención al cliente mediante inteligencia artificial, todo bajo una experiencia visual premium (estilo Apple VisionOS).

### 1.1. Objetivos Comerciales (Business Requirements)
1. **Catálogo Digital Premium:** Proveer un escaparate digital altamente responsivo, rápido y visualmente atractivo que aumente la tasa de conversión (consultas por WhatsApp).
2. **Gestión Bimonetaria (USD/ARS):** El mercado automotor requiere manejar precios en dólares y pesos argentinos de forma transparente, permitiendo al administrador actualizar la cotización global del dólar instantáneamente.
3. **Automatización de Atención (IA):** Reducir el tiempo de respuesta y calificar leads a través de un agente de Inteligencia Artificial (CentroAI) que conoce el stock en tiempo real y asesora sobre financiación y disponibilidad.
4. **Optimización de Costos y Escalabilidad:** Utilizar una infraestructura Serverless (Vercel + Neon DB + Cloudflare R2) para garantizar un costo cercano a cero en momentos de bajo tráfico y escalado automático sin intervención en picos de visitas.

---

## 2. Requisitos Funcionales

### 2.1. Módulo Público (Catálogo y Clientes)
- **Visualización de Inventario:** Listado de vehículos en tarjetas de cristal (Glassmorphism) con información clave (marca, modelo, año, kilometraje, precios en USD/ARS, y estado).
- **Filtros Avanzados y Búsqueda:** Búsqueda por texto (marca/modelo) y filtrado combinado (nuevos/usados, rango de precios, ordenamiento).
- **Búsqueda por Voz:** Integración de un micrófono en la barra de búsqueda principal que permite buscar vehículos dictando mediante voz.
- **Detalle del Vehículo (CarLightbox):** Vista inmersiva con carrusel deslizable de imágenes, detalles técnicos, y llamado a la acción (CTA) directo a WhatsApp pre-cargado con el modelo del auto.
- **SEO Técnico & OpenGraph Social:** Indexación mediante `robots.txt` y sitemap XML dinámico (`/sitemap.xml`), generación de metadatos OpenGraph dinámicos para previsualizaciones en WhatsApp y redes sociales (`/api/og-preview.js`), e inyección de datos estructurados Schema.org (`AutoDealer` y `Car`).
- **Carrusel Hero configurable:** Sección principal destacada configurable desde el panel de administración.

### 2.2. Módulo de Inteligencia Artificial (CentroAI)
- **Asistente Virtual Integrado:** Widget flotante en la esquina inferior derecha con un avatar 3D (Robot) animado según su estado (esperando, escuchando, pensando, hablando).
- **Conciencia de Contexto (Context-Aware):** La IA consulta el stock vigente en cada petición. La caché local en memoria por función serverless (`dataCache.js`, 90s TTL) evita golpes repetidos a Neon DB.
- **Entrada de Voz Multimodal (SOLID/GRASP):**
  - **Dictado en tiempo real (Web Speech API):** Transcripción instantánea mientras el usuario habla.
  - **Transcripción de Respaldo por IA (Gemini Flash):** Grabación de audio (`MediaRecorder`) enviada al servidor para transcripción precisa si el navegador no soporta dictado nativo.
  - **Auto-Envío:** Al presionar "Enviar" mientras se graba, frena la grabación y envía la consulta de forma fluida.
- **Modo LIVE (Conversación de Voz Continua):**
  - Modal inmersivo a pantalla completa con orbe holográfico animado que interactúa por voz sin necesidad de teclear.
  - **Aislamiento de Scroll (`useScrollIsolation`):** Previene que el scroll de la página de fondo se mueva durante la interacción por voz en dispositivos móviles y de escritorio.
  - **Síntesis de Voz Neural Argentina:** Audio generado por Microsoft Edge TTS (voz rioplatense Tomás) con fallback de alta disponibilidad a Google TTS.
- **Multi-Model Fallback:** Enrutador de resiliencia que prioriza Google Gemini (gemini-3.6-flash, gemini-3.5-flash-lite) y, en caso de cuota excedida o latencia, conmuta de forma transparente a Groq (qwen/qwen3.8-27b para parseo de fichas, openai/gpt-oss-120b y whisper-large-v3-turbo para audio).
- **Auditoría Post-Respuesta:** Clasificación automática de riesgos (`riskFlag`) y almacenamiento asíncrono en la tabla `chat_logs` de Neon DB sin demorar la entrega del stream al usuario.
- **Prevención de Abuso:** Limitador de peticiones defensivo en memoria por instancia (`api/_lib/rateLimiter.js`), con ventanas de 60 segundos y capacidad de hasta 10.000 IPs.

### 2.3. Módulo de Administración (Dashboard)
- **Autenticación Segura:** Sistema de login mediante JWT almacenado en `sessionStorage`.
- **Panel de Control (Dashboard):** Vista general con métricas en tiempo real (cantidad de vehículos en stock, valor total del inventario en USD).
- **Gestión de Stock (CRUD):** 
  - Alta, baja y modificación de vehículos.
  - **Subida de Imágenes Optimizada:** El cliente comprime las imágenes (Canvas a WebP/JPG) antes de subirlas al servidor (Cloudflare R2), ahorrando ancho de banda y almacenamiento.
  - **Ordenamiento de Imágenes:** Sistema Drag-and-Drop (Dnd-kit) para reordenar las fotos de un vehículo.
- **Configuración Global:** Modal unificado para actualizar el valor del Dólar (afectando de inmediato a todos los cálculos de la web) y seleccionar los autos destacados del Carrusel Hero.

---

## 3. Requisitos No Funcionales

### 3.1. Experiencia de Usuario y Diseño (UX/UI)
- **Estilo Visual VisionOS / iOS 18:** 
  - Uso intensivo de *Glassmorphism* (paneles translúcidos con desenfoque de fondo y bordes iluminados).
  - Sombras difusas y gradientes dinámicos.
- **Animaciones Fluidas:** Transiciones de página, apertura de modales, alertas y estados de botones impulsados por `framer-motion` a 60fps.
- **Responsive Design & Safe Area Compliance:**
  - Interfaces completamente adaptables (Mobile-first). Filtros colapsables y modales adaptativos en pantallas pequeñas.
  - **Dynamic Viewport Units (`dvh`):** El widget de CentroAI (modo expandido) y el modal CentroAI LIVE utilizan unidades de viewport dinámicas (`100dvh` y `calc(100dvh - ...)`) para recalcular fluidamente la altura visible cuando las barras de herramientas de navegadores móviles (Brave, Safari iOS, Chrome) se expanden o colapsan.
  - **Zonas Seguras (`safe-area-inset`):** Integración de `paddingTop: max(env(safe-area-inset-top), ...)` y `paddingBottom: max(env(safe-area-inset-bottom), ...)` garantizando que los botones de control (cerrar, reiniciar, minimizar, dictar) jamás queden tapados por muescas físicas (notches), barras de direcciones o barras de gestos virtuales.
  - **Touch Targets Optimizados:** Botones interactivos con targets mínimos accesibles (≥38x38px) y clase `touch-manipulation` para anular latencias de doble tap en pantallas táctiles.

### 3.2. Rendimiento y Conformidad (ISO/IEC 25010:2023 & RFC 9111)
- **Time Behaviour (Comportamiento Temporal):**
  - **Renderizado instantáneo (SWR Client):** El catálogo de portada se hidrata instantáneamente desde `sessionStorage` en visitas recurrentes durante la misma sesión.
  - **Edge Caching CDN (Vercel):** Catálogo y configuración pública con `s-maxage=30, stale-while-revalidate=60`. Sitemap con `s-maxage=3600`. Previsualizaciones OG con `s-maxage=300`.
  - **Caché en memoria por instancia:** `dataCache.js` mantiene resultados calientes por hasta 90 segundos por función serverless, amortiguando requests concurrentes a Neon DB.
  - **Caché perimetral Edge CDN:** El Edge de Vercel en São Paulo (`gru1`) y las cabeceras RFC 9111 SWR absorben el tráfico recurrente en ~20 ms sin requerir bases de datos intermedias tipo Redis.
- **Resource Utilization (Utilización de Recursos):**
  - **Normalización de Claves de Caché:** El cliente omite parámetros predeterminados, unificando todas las peticiones de portada bajo `/api/autos`.
  - **Deduplicación en Vuelo:** Llamadas concurrentes idénticas en el frontend comparten la misma promesa HTTP en memoria.
- **Métricas W3C Core Web Vitals:**
  - **LCP (Largest Contentful Paint):** Las 4 primeras tarjetas cargan con `loading="eager"` y `fetchPriority="high"`.
  - **CLS (Cumulative Layout Shift):** Contenedores con relación de aspecto fija `aspect-[16/10]` para anular saltos visuales mientras cargan las imágenes desde Cloudflare R2.
- **Almacenamiento de Fotos (Cloudflare R2):** Imágenes servidas con `Cache-Control: public, max-age=31536000, immutable` y **costo $0 de egress**.

### 3.3. Seguridad (Security)
- **Cabeceras HTTP Estrictas (Security Headers):** Configuración en `vercel.json` con HSTS (2 años preload), mitigación de ataques MIME (`nosniff`), aislamiento de marcos (`X-Frame-Options: SAMEORIGIN`) y `Referrer-Policy: strict-origin-when-cross-origin`.
- **Políticas de Permisos (Permissions-Policy):** Control explícito de accesos al hardware (`microphone=(self)`).
- **Control de Abuso y Fuerza Bruta (Rate Limiting):** Prevención de abusos y ataques de fuerza bruta en los endpoints `/api/login` (5 req/min), `/api/chat` (10 req/min), `/api/transcribe` (15 req/min) y `/api/parse-car` (15 req/min) mediante limitador en memoria por instancia.
- **Autenticación Criptográfica Defensiva:** Comparación de contraseñas resistente a ataques de temporización (`crypto.timingSafeEqual`) y tokens JWT con expiración estricta (`jose`).
- **Manejo de Secretos:** Claves de APIs (AWS, Neon, Gemini, Groq, JWT Secret) aisladas del bundle de cliente en variables de entorno de Vercel.

### 3.4. Confiabilidad y Calidad de Código (Reliability & Testing)
- **Suite Automatizada de Pruebas (Vitest):** Cobertura unitaria de esquemas Zod (auth, catalog, uploads, config), evaluación del comportamiento del rate limiter ante saturación de peticiones y validación criptográfica de tokens y funciones defensivas.

---

## 4. Arquitectura de Software y Patrones de Diseño

El código base respeta firmemente los estándares de **Clean Architecture**, **SOLID** y **GRASP**.

### 4.1. Separación en Capas (Backend `api/`)
- **Controladores (`api/*.js`):** Funciones Serverless delgadas que solo validan esquemas de entrada (Zod) y delegan la ejecución.
- **Servicios (`api/_services/`):** Lógica de negocio (ej. `chatService.js`, `transcriptionService.js`, `storageService.js`).
- **Repositorios (`api/_repositories/`):** Acceso directo a bases de datos o almacenamiento (`chatLogsRepository.js`).
- **Librerías / Core (`api/_lib/`):** Herramientas transversales (`apiHandler.js` para manejo de errores globales, `rateLimiter.js`).

### 4.2. Principios SOLID Implementados (Ejemplo: Sistema de Voz)
- **S - Single Responsibility Principle (SRP):**
  - `audioRecorder.js`: Solo gestiona el hardware del micrófono (MediaStream) y retorna un Blob.
  - `transcriptionService.js` (Backend/Frontend): Solo se encarga de convertir audio a texto usando un motor de IA o Web Speech.
  - `useVoiceInput.js`: Solo actúa como adaptador/controlador conectando los servicios con el estado de React.
- **O - Open / Closed Principle (OCP):**
  - **Patrón Strategy + Provider Registry:** El servicio de transcripción backend (`api/_services/transcriptionService.js`) permite registrar nuevos motores de IA (ej: Whisper, Claude) sin modificar el controlador original. El Frontend permite inyectar estrategias de transcripción personalizadas.
- **D - Dependency Inversion Principle (DIP):**
  - Componentes de alto nivel como `ChatAgent` o `SearchBar` dependen de abstracciones (`useVoiceInput`), no de implementaciones concretas de red (`fetch`) ni de manipulación binaria (`FileReader`).

### 4.3. Patrones GRASP Implementados
- **Alta Cohesión / Bajo Acoplamiento:** Los servicios están altamente enfocados en su tarea. Modificar cómo graba el micrófono el navegador no afecta a la lógica de transcripción, ni a la UI de React.
- **Controlador:** Los Custom Hooks (como `useVoiceInput` o `useChatAgent`) asumen el rol de controladores de interfaz de usuario, limpiando a los componentes visuales de lógica pesada.
- **Variaciones Protegidas:** Diferencias entre navegadores (Safari iOS vs Chrome, soporte de Web Speech API, fallos de permisos) quedan ocultas detrás del contrato uniforme del `AudioRecorder` y las estrategias de transcripción híbridas.

---
*Documento actualizado en Septiembre 2026.*
