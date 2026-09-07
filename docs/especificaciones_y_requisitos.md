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
- **Carrusel Hero configurable:** Sección principal destacada configurable desde el panel de administración.

### 2.2. Módulo de Inteligencia Artificial (CentroAI)
- **Asistente Virtual Integrado:** Widget flotante en la esquina inferior derecha con un avatar 3D (Robot) animado según su estado (esperando, escuchando, pensando, hablando).
- **Conciencia de Contexto (Context-Aware):** La IA tiene acceso en tiempo real a la base de datos (mediante inyección de contexto en el prompt) para responder exactamente qué autos hay en stock, precios y características.
- **Entrada de Voz Multimodal (SOLID/GRASP):**
  - **Dictado en tiempo real (Web Speech API):** Transcripción instantánea mientras el usuario habla.
  - **Transcripción de Respaldo por IA (Gemini Flash):** Grabación de audio (`MediaRecorder`) enviada al servidor para transcripción precisa si el navegador no soporta dictado nativo.
  - **Auto-Envío:** Al presionar "Enviar" mientras se graba, frena la grabación y envía la consulta de forma fluida.
- **Prevención de Abuso:** Limitador de peticiones (Rate Limiter) respaldado por Upstash Redis para evitar consumo masivo de la API de IA.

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
- **Responsive Design:** Interfaces completamente adaptables (Mobile-first). Filtros colapsables y modales adaptativos en pantallas pequeñas.

### 3.2. Rendimiento (Performance)
- **Edge Caching:** Las respuestas públicas (ej. lista de autos) se cachean en el borde de Vercel (CDN) mediante cabeceras `stale-while-revalidate`, logrando tiempos de respuesta de milisegundos y protegiendo la base de datos.
- **Compresión de Imágenes:** Las fotos subidas a Cloudflare R2 se sirven optimizadas e inmutables (`Cache-Control: immutable, max-age=31536000`).
- **TTFB (Time to First Byte):** Minimizado por la distribución global de las Serverless Functions.

### 3.3. Seguridad (Security)
- **Cabeceras HTTP (Security Headers):** Configuración en `vercel.json` con mitigación de XSS (`nosniff`, `X-Frame-Options`).
- **Políticas de Permisos (Permissions-Policy):** Control explícito de accesos al hardware (`microphone=(self)`).
- **Rate Limiting:** Prevención de DDoS y fuerza bruta en los endpoints `/api/login` y `/api/chat` usando IP tracking con Upstash Redis.
- **Manejo de Secretos:** Claves de APIs (AWS, Neon, Gemini, JWT Secret) almacenadas de forma segura en las variables de entorno de Vercel.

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
