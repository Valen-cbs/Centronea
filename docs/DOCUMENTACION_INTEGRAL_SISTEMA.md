> Referencia histórica. Los contratos técnicos actuales y las correcciones del 18/09/2026 se documentan en [arquitectura.md](arquitectura.md) y [refactorizacion-2026-09-18.md](refactorizacion-2026-09-18.md). El esquema SQL vigente está en [esquema-verificado.sql](esquema-verificado.sql).

# Documentación Integral de Especificaciones, Arquitectura y Requisitos del Sistema Centronea

> **Versión del Sistema:** 2.0+ (Enterprise Serverless Edition)  
> **Fecha de Consolidación:** Septiembre 2026  
> **Estado:** Aprobado / Especificación Exhaustiva Consolidada  
> **Conformidad Normativa:** ISO/IEC 25010:2023, RFC 9111, IEEE 730-2014, W3C Web Vitals  
> **Patrones Arquitectónicos:** Clean Architecture, SOLID, GRASP, Serverless Multi-Cloud  

---

## Índice General

1. [Visión General, Propósito y Alcance](#1-visión-general-propósito-y-alcance)
   - 1.1. Propósito del Sistema
   - 1.2. Alcance y Contexto Operativo
   - 1.3. Actores del Sistema
   - 1.4. Stack Tecnológico e Infraestructura Distribuida
2. [Requisitos de Negocio (Business Requirements)](#2-requisitos-de-negocio-business-requirements)
   - 2.1. Objetivos Estratégicos Comerciales
   - 2.2. Reglas de Negocio Institucionales (Políticas de Venta)
   - 2.3. Financiación, Garantías y Permutas
   - 2.4. Protocolo de Atención Comercial y Derivación
3. [Requisitos Funcionales del Sistema](#3-requisitos-funcionales-del-sistema)
   - 3.1. Módulo 1: Catálogo Público y Experiencia de Usuario
   - 3.2. Módulo 2: Asistente Virtual Inteligente (CentroAI Chat & LIVE)
   - 3.3. Módulo 3: Panel de Administración y Gestión Operativa
   - 3.4. Módulo 4: SEO Técnico, Social OpenGraph y Rastreabilidad
4. [Requisitos No Funcionales del Sistema](#4-requisitos-no-funcionales-del-sistema)
   - 4.1. Rendimiento y Eficiencia Temporal (ISO/IEC 25010:2023 & RFC 9111)
   - 4.2. Seguridad, Privacidad y Autenticación Defensiva
   - 4.3. Usabilidad, Ergonomía Visual y Accesibilidad (UX/UI VisionOS)
   - 4.4. Fiabilidad, Tolerancia a Fallos y Alta Disponibilidad
   - 4.5. Mantenibilidad, Calidad de Código y Arquitectura Limpia
5. [Diagramas de Casos de Uso (UML)](#5-diagramas-de-casos-de-uso-uml)
   - 5.1. Diagrama General del Sistema
   - 5.2. Diagrama del Subsistema Catálogo Público
   - 5.3. Diagrama del Subsistema CentroAI (IA y Voz)
   - 5.4. Diagrama del Subsistema Panel Administrativo
6. [Descripción Detallada de Casos de Uso](#6-descripción-detallada-de-casos-de-uso)
   - CU-01: Explorar e interactuar con el Catálogo de Vehículos
   - CU-02: Búsqueda por Voz en el Catálogo
   - CU-03: Visualizar Ficha Técnica y Galería Multimedia
   - CU-04: Compartir Vehículo en Redes Sociales (OpenGraph)
   - CU-05: Contactar al Asesor Comercial vía WhatsApp
   - CU-06: Consultar a CentroAI en Modo Chat Escrito
   - CU-07: Conversar con CentroAI en Modo LIVE (Manos Libres)
   - CU-08: Iniciar Sesión en el Panel Administrativo
   - CU-09: Gestionar Inventario de Vehículos (CRUD y Multimedia)
   - CU-10: Cargar Vehículo Asistido por IA (AI Car Creator)
   - CU-11: Gestionar Configuración Global (Cotización USD y Carrusel)
   - CU-12: Gestionar Guía Comercial del Asistente Virtual
   - CU-13: Consultar Reportes Analíticos de Métricas (Looker Studio)
7. [Diagramas de Secuencia (UML)](#7-diagramas-de-secuencia-uml)
   - DS-01: Consulta de Catálogo con Caché Multicapa de 5 Niveles
   - DS-02: Consulta Conversacional CentroAI con Streaming y Fallback
   - DS-03: Sesión CentroAI LIVE con Pipelining de Audio por Oraciones
   - DS-04: Alta y Optimización de Vehículo con Carga a Cloudflare R2
   - DS-05: Parseo y Creación Asistida por Voz/Texto (parse-car)
   - DS-06: Autenticación Administrativa Defensiva y Protección Anti-Fuerza Bruta
8. [Diagramas de Clases y Arquitectura de Datos](#8-diagramas-de-clases-y-arquitectura-de-datos)
   - 8.1. Arquitectura en Capas (Clean Architecture Frontend & Backend)
   - 8.2. Diagrama de Clases y Contratos de Dominio
   - 8.3. Modelo de Datos Relacional (PostgreSQL Neon) e Índices
9. [Matriz de Trazabilidad de Requisitos](#9-matriz-de-trazabilidad-de-requisitos)
10. [Plan de Consolidación Documental y Conclusiones](#10-plan-de-consolidación-documental-y-conclusiones)

---

## 1. Visión General, Propósito y Alcance

### 1.1. Propósito del Sistema
**Centronea** es una plataforma digital integral de exhibición, gestión comercial y atención automatizada de vehículos para una concesionaria automotriz líder. El sistema sustituye los procesos comerciales tradicionales y los catálogos estáticos mediante una experiencia digital de vanguardia que combina una interfaz inmersiva inspirada en Apple VisionOS / iOS 18 con un motor de Inteligencia Artificial generativa y conversacional (CentroAI) de ultra-baja latencia.

### 1.2. Alcance y Contexto Operativo
El sistema abarca el ciclo completo de interacción entre los clientes y la concesionaria, así como la operación interna del titular:
1. **Público externo (Visitantes / Compradores):** Acceso instantáneo al inventario actualizado, fichas técnicas con fotos de alta resolución, búsqueda por texto o voz, simulación de condiciones comerciales, asesoramiento automatizado por chat o conversación por voz natural argentina, y derivación directa a WhatsApp con asesores humanos.
2. **Administración interna (Titular / Dueño Miguel):** Control total del inventario de unidades (altas, bajas, modificaciones, ordenamiento visual de fotografías), carga asistida por IA mediante dictado por voz o texto no estructurado, actualización instantánea de la cotización cambiaria Dólar/Pesos, personalización dinámica de las políticas comerciales de la IA y acceso a métricas comerciales consolidadas.
3. **Plataforma e Infraestructura:** Arquitectura Serverless desacoplada distribuida globalmente, con costo operativo de egreso de datos nulo ($0 egress), tolerancia a fallos multi-modelo y cumplimiento estricto de estándares internacionales de ingeniería de software.

### 1.3. Actores del Sistema

| Actor | Tipo | Descripción y Rol en el Sistema |
| :--- | :--- | :--- |
| **Visitante / Cliente** | Humano (Público) | Usuario final que navega por el catálogo, filtra vehículos, escucha/lee respuestas de CentroAI y solicita contacto comercial vía WhatsApp. |
| **Administrador (Miguel)** | Humano (Autenticado) | Dueño de la concesionaria. Gestiona vehículos, ajusta cotizaciones, administra la guía comercial de la IA y visualiza métricas de negocio. |
| **CentroAI (Asistente Virtual)** | Sistema (Agente Autónomo) | Entidad inteligente que procesa lenguaje natural, asume el contexto del stock vigente y asesora comercialmente por texto o voz hands-free. |
| **Vercel Edge Network** | Infraestructura | Red perimetral (CDN) que sirve bundles estáticos, cachea respuestas HTTP según RFC 9111 y ejecuta Serverless Functions. |
| **Neon PostgreSQL** | Base de Datos | Base de datos relacional serverless sobre HTTP que almacena autos, configuraciones globales y registros de auditoría de IA. |
| **Cloudflare R2** | Almacenamiento | Object Storage compatible con AWS S3 que aloja imágenes optimizadas con entrega inmutable y costo cero de transferencia saliente. |
| **Google Gemini & Groq** | Proveedores de IA | Modelos fundacionales (Gemini 2.5 Flash y Llama 3.3 70B Versatile) que generan respuestas conversacionales y estructuran datos de autos. |
| **Microsoft Azure / Google TTS** | Servicios de Audio | Motores de síntesis neural de texto a voz (Tomás Rioplatense) que alimentan la experiencia CentroAI LIVE. |
| **WhatsApp Business API** | Servicio Externo | Canal conversacional humano directo para el cierre de operaciones y reserva presencial de unidades. |

### 1.4. Stack Tecnológico e Infraestructura Distribuida

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                CLIENTE (NAVEGADOR WEB)                                 │
│  React 19 + Vite 6 (SPA) │ Tailwind CSS (VisionOS Glass) │ Framer Motion │ Web Audio API│
└────────────────────────────────────────┬───────────────────────────────────────────────┘
                                         │
        ┌────────────────────────────────┼────────────────────────────────┐
        ▼ (Fotos WebP/JPG Inmutables)   ▼ (HTML/JS/API REST)             ▼ (Voz / Live)
┌───────────────────────┐       ┌────────────────────────┐      ┌────────────────────────┐
│    CLOUDFLARE R2      │       │    VERCEL EDGE CDN     │      │   CENTROAI PIPELINE    │
│  Object Storage S3    │       │ Políticas RFC 9111     │      │ Web Speech API / VAD   │
│  Egress Cost: $0      │       │ SWR: 24 Horas          │      │ Sentence-level chunking│
│  Cache: 1 Año (PoPs)  │       │ Latencia: ~15-25ms     │      │ msedge-tts (es-AR)     │
└───────────────────────┘       └───────────┬────────────┘      └───────────┬────────────┘
                                            │ (Cache Miss)                  │
                                            ▼                               ▼
                                ┌────────────────────────────────────────────────────────┐
                                │            VERCEL SERVERLESS FUNCTIONS (NODE.JS)       │
                                │  Controladores /api/* │ Schemas Zod │ JWT jose          │
                                │  Memoria RAM TTL 15m  │ Background Task (waitUntil)    │
                                └───────────┬───────────────────────────────┬────────────┘
                                            │                               │
                      ┌─────────────────────┴───────┐                       │
                      ▼                             ▼                       ▼
          ┌───────────────────────┐     ┌───────────────────────┐ ┌──────────────────────┐
          │  NEON POSTGRESQL DB   │     │  UPSTASH REDIS CLOUD  │ │ LLM PROVIDERS ENGINE │
          │ Serverless SQL/HTTP   │     │ Sliding Window Limiter│ │ Primary: Gemini 2.5  │
          │ autos, config, logs   │     │ 5 req/m (Login)       │ │ Fallback: Groq 70B   │
          │ B-Tree & GIN Trigram  │     │ 10 req/m (Chat)       │ │ Resiliencia 0 retries│
          └───────────────────────┘     └───────────────────────┘ └──────────────────────┘
```

---

## 2. Requisitos de Negocio (Business Requirements)

### 2.1. Objetivos Estratégicos Comerciales
- **RN-OBJ-01 (Escaparate Digital de Alta Conversión):** Exhibir el stock de vehículos disponibles en un formato visual atractivo e interactivo, reduciendo la fricción para que el usuario inicie contacto comercial por WhatsApp.
- **RN-OBJ-02 (Transparencia Cambiaria Bimonetaria):** Gestionar y exhibir precios en Dólares Estadounidenses (USD) y Pesos Argentinos (ARS) de forma simultánea y exacta, permitiendo al administrador ajustar el tipo de cambio oficial/paralelo centralizado con impacto inmediato en todo el catálogo.
- **RN-OBJ-03 (Automatización de Atención 24/7 con IA):** Filtrar y calificar potenciales compradores a través de CentroAI, resolviendo dudas mecánicas, financieras y de permuta en cualquier horario sin intervención humana inmediata.
- **RN-OBJ-04 (Costo Operativo Cero en Egreso):** Preservar la viabilidad económica de la concesionaria mediante una arquitectura Serverless que no genere costos fijos mensuales ni penalidades tarifarias por consumo masivo de imágenes o ancho de banda.

### 2.2. Reglas de Negocio Institucionales (Políticas de Venta)

```mermaid
flowchart TD
    A[Consulta de Cliente] --> B{¿Solicita Financiación?}
    B -- Sí --> C{¿Año >= 2018?}
    C -- No --> D[Rechazo: Solo modelos 2018 en adelante]
    C -- Sí --> E[Crédito Prendario: Anticipo min 30% + 12-48 cuotas en ARS]
    B -- No --> F{¿Ofrece Permuta?}
    F -- Sí --> G[Llave contra llave: Cotización preliminar online + Tasación física]
    F -- No --> H{¿Cierre / Visita / Reserva?}
    H -- Sí --> I[Derivación Directa a Miguel por WhatsApp]
    H -- No --> J[CentroAI responde con Stock Oficial de Neon DB]
```

- **RN-POL-01 (Veracidad Estricta del Inventario):** El sistema (y en particular CentroAI) solo puede ofrecer, describir y cotizar vehículos que se encuentren efectivamente cargados en la base de datos con estado distinto a `Vendido`. Queda estrictamente prohibida la invención de unidades o promociones inexistentes.
- **RN-POL-02 (Política de Bimonetarismo y Conversión):**
  - Cada vehículo puede tener precio fijado en USD, en ARS, o en ambos.
  - Si un vehículo cuenta únicamente con precio en USD, el sistema calcula dinámicamente su valor en ARS multiplicando por `usd_to_ars_rate` de la tabla `configuracion`.
  - Si un vehículo cuenta únicamente con precio en ARS, el sistema calcula su valor en USD dividiendo por dicha cotización.
  - Ante una falla de lectura de configuración, el servidor aplica una tasa de resguardo (`DEFAULT_FALLBACK_RATE = 1350`).
- **RN-POL-03 (Exclusión de Vehículos Vendidos):** Los vehículos marcados con estado `Vendido` deben ocultarse automáticamente del catálogo público y de las sugerencias del asistente virtual, manteniéndose únicamente accesibles en el panel privado de administración para propósitos históricos y de auditoría.

### 2.3. Financiación, Garantías y Permutas
- **RN-FIN-01 (Requisitos de Financiación Prendaria):**
  - Aplicable **únicamente** a vehículos modelo año **2018 en adelante**.
  - **Anticipo mínimo requerido:** 30% del valor total de lista del vehículo.
  - **Plazos disponibles:** Saldo financiable en 12, 24, 36 o 48 cuotas fijas en pesos argentinos (ARS).
  - **Requisitos formales:** Presentación de DNI argentino y calificación crediticia favorable. Aprobación en el día.
  - **Prohibición:** No existe financiación del 100% bajo ninguna circunstancia (requiere anticipo o permuta).
- **RN-GAR-01 (Garantía Mecánica y Peritaje Técnico):**
  - Todos los vehículos usados seleccionados son sometidos a un peritaje técnico integral de más de 100 puntos (tren delantero, frenos, motor, caja de cambios, componentes electrónicos y estructura).
  - Cobertura de garantía mecánica incluida por **3 meses** sobre motor y caja de cambios.
  - Documentación 100% garantizada, sin multas pendientes ni deudas de patentes, lista para transferencia registral inmediata.
- **RN-PER-01 (Política de Permutas - Llave contra Llave):**
  - Se reciben vehículos usados como parte de pago.
  - La cotización inicial comunicada por chat o WhatsApp reviste carácter estrictamente preliminar.
  - La tasación económica vinculante y definitiva se realiza presencialmente en la sede de Centronea tras la inspección física y mecánica.

### 2.4. Protocolo de Atención Comercial y Derivación
- **RN-ATE-01 (Autonomía Resolutiva de CentroAI):** El asistente virtual debe responder con solvencia las preguntas frecuentes sobre modelos, kilometrajes, equipamiento, financiación y garantías, evitando saturar a los asesores humanos con consultas triviales.
- **RN-ATE-02 (Criterio de Derivación Humana):** La derivación al titular (Miguel) mediante el enlace `[Hablar con Miguel por WhatsApp](whatsapp:miguel)` solo debe presentarse cuando:
  1. El cliente exprese explícitamente el deseo de visitar la agencia o realizar una prueba de manejo.
  2. El cliente solicite una tasación presencial de su permuta o proponga una contraoferta comercial formal.
  3. El cliente requiera coordinar una reserva monetaria vinculante.
  4. Se suscite una contingencia técnica irrecuperable en el servicio de IA.

---

## 3. Requisitos Funcionales del Sistema

### 3.1. Módulo 1: Catálogo Público y Experiencia de Usuario
- **RF-CAT-01 (Visualización de Portada e Inventario):** El sistema debe desplegar las unidades disponibles en tarjetas estilizadas con estética *Glassmorphism*, presentando marca, modelo, año, kilometraje, precio en USD, precio en ARS y foto de portada.
- **RF-CAT-02 (Carrusel Hero Destacado):** La cabecera de la página principal debe presentar un carrusel dinámico con unidades destacadas. La configuración de qué vehículos aparecen se administra de forma centralizada.
- **RF-CAT-03 (Búsqueda Predictiva y Filtrado Multicriterio):**
  - Búsqueda en tiempo real por texto que evalúa coincidencias combinadas sobre marca, modelo y año.
  - Filtro por condición: `Todos`, `Nuevo` (0km) o `Usado`.
  - Filtro por rangos de precio interactivos según la moneda seleccionada (USD o ARS).
  - Ordenamiento multidireccional: Mayor precio, Menor precio, Año más reciente, Año más antiguo, Menor kilometraje.
- **RF-CAT-04 (Búsqueda por Voz en el Catálogo):** La barra de búsqueda debe incluir un botón de micrófono que capture el dictado del usuario mediante la Web Speech API del navegador e introduzca el término detectado directamente en el campo de texto.
- **RF-CAT-05 (Ficha Técnica y Galería Deslizable):**
  - Visualización completa de especificaciones, descripción del vendedor, opciones de pago y estado.
  - Galería interactiva deslizable (Swiper) de fotos en alta resolución.
  - Visualizador inmersivo a pantalla completa (CarLightbox) con zoom y navegación por gestos táctiles.
- **RF-CAT-06 (Navegación Instantánea SWR):** La transición desde el catálogo hacia la ficha de detalle de un auto debe realizarse en **0 milisegundos percibidos**, inyectando los datos existentes en memoria (`location.state` o `sessionStorage`) sin mostrar pantalla en blanco ni skeleton loaders mientras se consulta la galería completa en background.
- **RF-CAT-07 (Compartir Unidad):** Botón dedicado para copiar el enlace directo del vehículo al portapapeles o invocar el diálogo nativo `navigator.share()` en dispositivos móviles.
- **RF-CAT-08 (Selector de Tema Visual):** Soporte de cambio de apariencia entre modo oscuro (*Dark Mode VisionOS*) y modo claro (*Light Mode*) con persistencia en preferencias locales.

### 3.2. Módulo 2: Asistente Virtual Inteligente (CentroAI Chat & LIVE)
- **RF-IA-01 (Widget Flotante y Robot 3D Animado):** Un avatar tridimensional reactivo (CentroAIRobot) debe ubicarse en la esquina inferior derecha, cambiando su animación según su estado interno (`esperando`, `escuchando`, `pensando`, `hablando`).
- **RF-IA-02 (Carga Diferida - Code Splitting):** Para preservar el rendimiento, la ventana de chat interactiva (`ChatWindow`) debe cargarse asíncronamente solo cuando el usuario pasa el cursor sobre el widget o hace clic en él.
- **RF-IA-03 (Streaming de Texto HTTP Chunked):** Las respuestas de texto de CentroAI deben enviarse al navegador en flujo continuo en tiempo real (HTTP streaming sin esperar el párrafo completo), actualizando la pantalla a 60fps vía `requestAnimationFrame`.
- **RF-IA-04 (Conciencia de Contexto del Catálogo):** El backend debe inyectar automáticamente en el prompt del sistema el listado de vehículos disponibles (máximo 60 en chat, 30 en LIVE) y la guía comercial vigente, garantizando respuestas precisas y actualizadas.
- **RF-IA-05 (Control de Flujo Conversacional):** El usuario puede detener la generación de una respuesta en curso (`AbortController`) o solicitar regenerar la última intervención.
- **RF-IA-06 (CentroAI LIVE - Modo Manos Libres):**
  - Modal inmersivo a pantalla completa con un orbe neuronal holográfico animado que reacciona a la voz humana.
  - Detección de actividad vocal (VAD) y fin de turno adaptativo (650–750 ms).
  - Pipelining de audio: apenas el LLM produce la primera oración, esta se despacha a síntesis de voz, logrando una latencia al primer audio de ~1.1 segundos.
  - Reproducción secuencial de oraciones sin pausas (gapless) vía Web Audio API.
  - Capacidad de interrupción: si el usuario vuelve a hablar mientras CentroAI emite sonido, el sistema corta inmediatamente la reproducción y activa el estado de escucha.
- **RF-IA-07 (Síntesis de Voz Neural Argentina):** Generación de voz rioplatense mediante Microsoft Edge TTS (`es-AR-TomasNeural`), con fallback de emergencia a Google TTS y soporte de caché perimetral en Vercel CDN para respuestas cortas (<500 caracteres).
- **RF-IA-08 (Entrada de Voz Híbrida):** Dictado en el chat tradicional utilizando Web Speech API en español argentino; en caso de falta de soporte o fallo en el navegador, grabación automática y transcripción en el backend vía Google Gemini (`/api/transcribe`).
- **RF-IA-09 (Resiliencia Multi-Modelo):** Enrutador automático en backend que consulta primariamente a Google Gemini 2.5 Flash y conmuta transparentemente a Groq (Llama 3.3 70B Versatile) en caso de cuotas agotadas o errores de red.
- **RF-IA-10 (Auditoría Post-Respuesta y Flags de Riesgo):** Análisis automático al finalizar la generación para detectar patrones indebidos (descuentos no autorizados, desvíos de rol) y registro asíncrono en la tabla `chat_logs` de Neon DB mediante `waitUntil`.
- **RF-IA-11 (Protección Anti-Abuso):** Límite estricto de 10 peticiones por minuto por dirección IP implementado con Upstash Redis (Sliding Window Algorithm).

### 3.3. Módulo 3: Panel de Administración y Gestión Operativa
- **RF-ADM-01 (Autenticación Segura y Sesión):** Acceso restringido al panel mediante formulario de login con emisión de JSON Web Token (JWT) firmado con algoritmo criptográfico seguro, con verificación de tiempo constante y rate limiting (5 intentos/minuto).
- **RF-ADM-02 (Dashboard Métricas de Inventario):** Resumen estadístico inmediato con cantidad total de unidades en stock, valor acumulado del inventario en USD y estado del catálogo.
- **RF-ADM-03 (CRUD Integral de Vehículos):**
  - Creación y edición de fichas con validación Zod de campos obligatorios: marca, modelo, año, kilometraje, precios en USD/ARS, condición (Nuevo/Usado) y descripción comercial.
  - Baja lógica y eliminación física de registros e imágenes asociadas.
- **RF-ADM-04 (Gestor Multimedia y Compresión en Cliente):**
  - Carga masiva de fotografías con preprocesamiento en el navegador (redimensionamiento y compresión mediante HTML5 Canvas a WebP/JPG).
  - Subida directa al almacenamiento Cloudflare R2 vía API S3 sin saturar el ancho de banda del servidor.
  - Reordenamiento interactivo de fotografías mediante Drag-and-Drop (`@dnd-kit`).
- **RF-ADM-05 (Creador de Autos Asistido por IA - parse-car):**
  - Herramienta inteligente donde el administrador dicta o tipea una descripción informal de un vehículo (ej: *"Che cargame un Corolla 2022 blanco con 35000 km a 21000 dólares impecable"*).
  - El endpoint `/api/parse-car` procesa la instrucción con Gemini/Groq, extrae los campos estructurados en JSON, normaliza el estado (Nuevo/Usado) y redacta la descripción comercial automáticamente.
- **RF-ADM-06 (Configuración de Cotización Dólar):** Modal centralizado para modificar el valor cambiario `usd_to_ars_rate` en la tabla `configuracion`, actualizando los cálculos bimonetarios de toda la plataforma en tiempo real.
- **RF-ADM-07 (Configuración de Carrusel Hero):** Selector visual interactivo para definir qué vehículos componen la rotación destacada de la página de inicio.
- **RF-ADM-08 (Edición de la Guía Comercial de la IA):** Interfaz para personalizar el prompt base de CentroAI (`agent_business_guide`), permitiendo actualizar condiciones de financiación, promociones especiales o directivas de atención.
- **RF-ADM-09 (Visualización de Reporte Analítico Externo):** Sección integrada con inserción segura (iframe sandbox) de Google Looker Studio para análisis de visitas y métricas del catálogo.

### 3.4. Módulo 4: SEO Técnico, Social OpenGraph y Rastreabilidad
- **RF-SEO-01 (Directivas Robots):** Servir `/robots.txt` estático habilitando el rastreo del catálogo público y bloqueando taxativamente rutas administrativas (`/admin`, `/login`, `/api/`).
- **RF-SEO-02 (Sitemap XML Dinámico):** Endpoint `/api/sitemap.js` mapeado a `/sitemap.xml` con caché perimetral, que genera el mapa de URLs de todos los vehículos disponibles con prioridades y frecuencias de actualización normalizadas.
- **RF-SEO-03 (OpenGraph Social Preview Dinámico):** Endpoint `/api/og-preview.js` con reescritura en `vercel.json` para rastreadores sociales (WhatsApp, Facebook, Telegram, Twitter, LinkedIn). Entrega un HTML ultraligero con metaetiquetas `og:title`, `og:description` y `og:image` apuntando a Cloudflare R2 para generar fichas atractivas al compartir autos en redes sociales.
- **RF-SEO-04 (Marcado Estructurado JSON-LD):** Inyección dinámica de metadatos Schema.org:
  - `schema.org/AutoDealer` en la página de inicio.
  - `schema.org/Car` en cada ficha individual de vehículo, especificando marca, modelo, año, kilometraje, condición y ofertas de precio.

---

## 4. Requisitos No Funcionales del Sistema

### 4.1. Rendimiento y Eficiencia Temporal (ISO/IEC 25010:2023 & RFC 9111)
- **RNF-PERF-01 (Arquitectura de Caché Multicapa de 5 Niveles):**
  1. **Nivel 1 (Cliente / SWR en Navegador):** Hidratación en **0 ms** desde `sessionStorage` para visitas previas y navegación entre vistas.
  2. **Nivel 2 (Vercel Edge Network CDN):** Caché perimetral global con políticas RFC 9111: `s-maxage=120`, `stale-while-revalidate=86400` (24 horas). El 98% de las consultas públicas se sirven en **15–25 ms** sin despertar a la base de datos.
  3. **Nivel 3 (Memoria RAM Serverless):** Los repositorios backend mantienen en memoria caliente los datos de configuración y catálogo (TTL 15 min), respondiendo en **0.01 ms**.
  4. **Nivel 4 (Neon PostgreSQL Serverless):** Conexión SQL sobre HTTP (@neondatabase/serverless) con índices optimizados B-Tree y GIN Trigram, evitando la saturación del pool de conexiones.
  5. **Nivel 5 (Cloudflare R2 Object Storage):** Archivos multimedia servidos con cabecera `Cache-Control: public, max-age=31536000, immutable` y **$0 de costo de egreso**.
- **RNF-PERF-02 (Optimización Core Web Vitals):**
  - **LCP (Largest Contentful Paint) < 2.5s:** Las primeras 4 tarjetas del catálogo cargan con directivas `priority={true}`, `loading="eager"` y `fetchPriority="high"`. Preconexión anticipada (`preconnect`) a la CDN de R2 en el `<head>`.
  - **CLS (Cumulative Layout Shift) = 0:** Todos los contenedores de imágenes implementan proporciones fijas `aspect-[16/10]`.
  - **INP (Interaction to Next Paint) < 200ms / TBT reducido:** Reducción del bundle inicial de entrada en un **-75%** (de 91 kB a 22.8 kB) mediante desacople diferido (`React.lazy`) de componentes pesados de chat y partición de librerías (`vendor-dnd` y `vendor-swiper`).
- **RNF-PERF-03 (Consultas SQL Sargables):** Las consultas de filtrado por rango de precios en PostgreSQL se estructuran para aprovechar índices B-Tree estándar (`idx_autos_precio` e `idx_autos_precio_ars`), prohibiendo envoltorios de funciones dinámicas en la cláusula `WHERE`.
- **RNF-PERF-04 (Despacho de Tareas en Segundo Plano):** Las operaciones de auditoría, logging y persistencia en la base de datos tras las respuestas del asistente IA deben ejecutarse de forma asíncrona mediante `waitUntil` de `@vercel/functions`, garantizando el cierre inmediato del stream hacia el cliente.

### 4.2. Seguridad, Privacidad y Autenticación Defensiva
- **RNF-SEG-01 (Cabeceras HTTP Estrictas de Seguridad):** Configuración en `vercel.json` de:
  - `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` (HSTS de 2 años).
  - `X-Content-Type-Options: nosniff` (mitigación de ataques MIME sniffing).
  - `Referrer-Policy: strict-origin-when-cross-origin`.
  - `X-Frame-Options: SAMEORIGIN` (protección contra clickjacking permitiendo iframes propios).
  - `Permissions-Policy: camera=(), microphone=(self), geolocation=()` (restricción estricta de periféricos).
- **RNF-SEG-02 (Defensa contra Ataques de Temporización - Timing Attacks):** La validación de credenciales en `/api/login` debe procesarse mediante `crypto.timingSafeEqual` sobre digests criptográficos SHA-256 de longitud fija, eliminando fugas por canales laterales.
- **RNF-SEG-03 (Protección contra Fuerza Bruta y Abuso):**
  - Rate Limiting en `/api/login`: máximo **5 intentos por minuto por IP** (HTTP 429 + `Retry-After`).
  - Rate Limiting en `/api/chat`: máximo **10 peticiones por minuto por IP**.
  - Mecanismo implementado mediante Upstash Redis con fallback en memoria local.
- **RNF-SEG-04 (Aislamiento Criptográfico y Gestión de Secretos):** Las claves privadas de acceso (`DATABASE_URL`, `R2_SECRET_ACCESS_KEY`, `ADMIN_JWT_SECRET`, `GOOGLE_GENERATIVE_AI_API_KEY`, `GROQ_API_KEY`) deben mantenerse en variables de entorno de servidor de Vercel, con estricta prohibición de filtración hacia el bundle del navegador.
- **RNF-SEG-05 (Defensa del Prompt e Inyección):** El prompt del sistema de CentroAI incluye guardrails que impiden la alteración de su rol, la divulgación de las directivas internas del sistema o la invención de beneficios comerciales vinculantes.

### 4.3. Usabilidad, Ergonomía Visual y Accesibilidad (UX/UI VisionOS)
- **RNF-UX-01 (Estética Apple VisionOS / iOS 18):** Paneles translúcidos de cristal con desenfoque de fondo (*backdrop-filter: blur*), gradientes sutiles y bordes iluminados.
- **RNF-UX-02 (Conformidad con Zonas Seguras y Viewport Dinámico):**
  - Integración de unidades de altura dinámica (`100dvh` y `calc(100dvh - ...)`) para anular desbordes ante la aparición de barras del navegador móvil.
  - Zonas seguras mediante `env(safe-area-inset-top)` y `env(safe-area-inset-bottom)` asegurando que ningún botón de acción quede cubierto por notches o barras de navegación virtuales.
  - Targets táctiles mínimos de **≥38x38px** y directiva CSS `touch-manipulation`.
- **RNF-UX-03 (Aislamiento de Desplazamiento - useScrollIsolation):** Los modales interactivos (CentroAI LIVE y lightbox) deben congelar el scroll del documento de fondo en dispositivos móviles y de escritorio, restableciéndolo suavemente al cerrarse.
- **RNF-UX-04 (Accesibilidad W3C WCAG y Movimiento Reducido):**
  - Navegación integral asistida por teclado con anclaje directo de "Salto al contenido".
  - Anuncios ARIA (`aria-live="polite"`) para cambios en resultados de búsqueda y catálogos.
  - Respeto a las preferencias del usuario mediante la media query `@media (prefers-reduced-motion: reduce)`, atenuando animaciones en Framer Motion.

### 4.4. Fiabilidad, Tolerancia a Fallos y Alta Disponibilidad
- **RNF-REL-01 (Arquitectura Multi-Proveedor de IA):** Si el proveedor primario (Google Gemini) agota su cuota de peticiones o sufre demoras de red, el sistema conmuta en tiempo real hacia Groq sin interrumpir la experiencia del usuario.
- **RNF-REL-02 (Fallback Multi-Motor de Síntesis de Voz):** El servicio de TTS recurre a Microsoft Edge Neural TTS y, ante cualquier degradación del servicio, conmuta automáticamente a Google TTS.
- **RNF-REL-03 (Degradación Graciosa de Base de Datos):** Si Neon PostgreSQL experimenta un reinicio en frío o indisponibilidad temporal, el asistente virtual responde con un mensaje comercial de contingencia informando la situación y ofreciendo enlace directo a WhatsApp.

### 4.5. Mantenibilidad, Calidad de Código y Arquitectura Limpia
- **RNF-MAN-01 (Patrones Arquitectónicos SOLID y GRASP):**
  - *Single Responsibility Principle:* Separación estricta entre captura física de audio (`AudioRecorder`), servicio de transcripción (`transcriptionService`), síntesis neural (`neuralSpeechPlayer`) y controladores React (`useVoiceInput`, `useLiveSession`).
  - *Open/Closed Principle & Strategy Pattern:* El servicio backend de transcripción e inferencia permite registrar nuevos proveedores (OpenAI, Anthropic, Whisper) sin alterar el controlador API existente.
  - *Protected Variations (GRASP):* Contratos de dominio normalizados en `src/types/domain.js` aíslan a los componentes de la interfaz de mutaciones en los esquemas de bases de datos.
- **RNF-MAN-02 (Suite de Pruebas Automatizadas con Vitest):** Cobertura de pruebas unitarias sobre esquemas de validación Zod, rate limiting, lógica de autenticación criptográfica timing-safe y utilidades de precios.

---

## 5. Diagramas de Casos de Uso (UML)

### 5.1. Diagrama General del Sistema

```mermaid
flowchart TD
    subgraph Actores
        V["👤 Visitante / Cliente"]
        A["👨‍💼 Administrador (Miguel)"]
        AI["🤖 CentroAI (Asistente Virtual)"]
        SYS["☁️ Servicios Externos\n(Neon, R2, Gemini, Groq, EdgeTTS)"]
    end

    subgraph "Centronea Platform"
        subgraph "Subsistema Catálogo Público"
            CU01(["CU-01: Explorar Catálogo"])
            CU02(["CU-02: Búsqueda por Voz"])
            CU03(["CU-03: Ver Ficha y Galería"])
            CU04(["CU-04: Compartir en Redes (OG)"])
            CU05(["CU-05: Contactar por WhatsApp"])
        end

        subgraph "Subsistema CentroAI (IA y Voz)"
            CU06(["CU-06: Chat Escrito con IA"])
            CU07(["CU-07: Conversación LIVE Manos Libres"])
        end

        subgraph "Subsistema Gestión Administrativa"
            CU08(["CU-08: Iniciar Sesión (Login)"])
            CU09(["CU-09: Gestionar Stock (CRUD)"])
            CU10(["CU-10: Cargar Auto con IA (parse-car)"])
            CU11(["CU-11: Configurar Cotización y Hero"])
            CU12(["CU-12: Gestionar Guía Comercial IA"])
            CU13(["CU-13: Ver Reportes (Looker)"])
        end
    end

    V --> CU01
    V --> CU02
    V --> CU03
    V --> CU04
    V --> CU05
    V --> CU06
    V --> CU07

    A --> CU08
    A --> CU09
    A --> CU10
    A --> CU11
    A --> CU12
    A --> CU13

    CU06 -.-> AI
    CU07 -.-> AI
    CU10 -.-> AI

    CU01 -.-> SYS
    CU06 -.-> SYS
    CU07 -.-> SYS
    CU09 -.-> SYS
    CU10 -.-> SYS
```

### 5.2. Diagrama del Subsistema Catálogo Público

```mermaid
flowchart LR
    Visitante["👤 Visitante"]

    subgraph "Catálogo Público"
        CU01["CU-01: Explorar Catálogo\n(Filtros, Orden, SWR)"]
        CU02["CU-02: Búsqueda por Voz"]
        CU03["CU-03: Ver Detalle\n(Ficha Técnica, Lightbox)"]
        CU04["CU-04: Compartir Auto\n(OpenGraph / Redes)"]
        CU05["CU-05: Contactar Asesor\n(WhatsApp Directo)"]
    end

    Visitante --> CU01
    Visitante --> CU02
    Visitante --> CU03
    Visitante --> CU04
    Visitante --> CU05

    CU02 -.->|<<extend>>| CU01
    CU03 -.->|<<include>>| CU05
```

### 5.3. Diagrama del Subsistema CentroAI (IA y Voz)

```mermaid
flowchart LR
    Usuario["👤 Usuario / Visitante"]
    CentroAI["🤖 CentroAI Engine"]

    subgraph "Asistente Inteligente"
        CU06["CU-06: Chat Escrito con IA"]
        CU06A["Dictado de Consulta (Web Speech / Gemini)"]
        CU06B["Streaming de Texto (Chunked)"]
        CU06C["Auditoría Asíncrona (chat_logs)"]

        CU07["CU-07: Modo LIVE Manos Libres"]
        CU07A["Captura y VAD Adaptativo"]
        CU07B["Pipelining de Síntesis Neural (msedge-tts)"]
        CU07C["Detección de Interrupción Vocal"]
    end

    Usuario --> CU06
    Usuario --> CU07

    CU06 -.->|<<include>>| CU06B
    CU06 -.->|<<include>>| CU06C
    CU06A -.->|<<extend>>| CU06

    CU07 -.->|<<include>>| CU07A
    CU07 -.->|<<include>>| CU07B
    CU07 -.->|<<include>>| CU07C

    CU06B --- CentroAI
    CU07B --- CentroAI
```

### 5.4. Diagrama del Subsistema Panel Administrativo

```mermaid
flowchart LR
    Admin["👨‍💼 Miguel (Administrador)"]

    subgraph "Panel de Control Privado"
        CU08["CU-08: Iniciar Sesión (JWT Defensivo)"]
        CU09["CU-09: Gestionar Inventario (CRUD)"]
        CU09A["Compresión en Cliente & Upload R2"]
        CU09B["Reordenar Fotos (Drag & Drop)"]
        CU10["CU-10: Cargar Auto con IA (parse-car)"]
        CU11["CU-11: Configurar Cotización USD y Hero"]
        CU12["CU-12: Gestionar Guía Comercial IA"]
        CU13["CU-13: Ver Reporte Looker Studio"]
    end

    Admin --> CU08
    Admin --> CU09
    Admin --> CU10
    Admin --> CU11
    Admin --> CU12
    Admin --> CU13

    CU09 -.->|<<include>>| CU09A
    CU09 -.->|<<include>>| CU09B
    CU10 -.->|<<extend>>| CU09
```

---

## 6. Descripción Detallada de Casos de Uso

### CU-01: Explorar e interactuar con el Catálogo de Vehículos
- **Identificador:** CU-01
- **Nombre:** Explorar e interactuar con el Catálogo de Vehículos
- **Actores:** Visitante / Cliente (Primario), Vercel Edge CDN / Neon DB (Secundarios).
- **Propósito:** Permitir al usuario visualizar, filtrar y ordenar el inventario de vehículos con tiempos de respuesta instantáneos.
- **Precondiciones:** El visitante accede a la URL de Centronea con un navegador moderno.
- **Disparador:** El visitante carga la página de inicio (`/`) o modifica criterios de filtrado.
- **Flujo Principal:**
  1. El cliente web verifica la presencia de datos válidos en `sessionStorage`.
  2. Si existen datos en caché local, se renderizan inmediatamente las tarjetas en pantalla (0 ms).
  3. En paralelo o ante caché ausente, el hook `useAutosCatalog` dispara una petición HTTP limpia `GET /api/autos`.
  4. Vercel Edge evalúa la caché perimetral (RFC 9111). Si hay acierto (hit), entrega el JSON en 15–25 ms.
  5. El usuario interactúa con la barra de filtros: selecciona condición (Nuevo/Usado), ajusta el rango de precio o cambia el ordenamiento (menor/mayor precio, año, kilometraje).
  6. El componente reinicia la paginación a la página 1 de forma atómica y actualiza la grilla de vehículos con animación suave de Framer Motion.
  7. Los lectores de pantalla reciben un anuncio accesible (`aria-live`) informando la cantidad de coincidencias.
- **Flujos Alternativos:**
  - *FA-01 (Sin resultados):* Si los filtros no arrojan coincidencias, el sistema despliega el componente `EmptyState` ofreciendo limpiar los filtros con un clic.
  - *FA-02 (Error de red):* Si la conexión falla, se presenta un mensaje de error claro con botón para reintentar la consulta.
- **Postcondiciones:** El usuario visualiza la grilla de vehículos actualizada según sus criterios de preferencia.

---

### CU-02: Búsqueda por Voz en el Catálogo
- **Identificador:** CU-02
- **Nombre:** Búsqueda por Voz en el Catálogo
- **Actores:** Visitante / Cliente (Primario), Web Speech API del Navegador (Secundario).
- **Propósito:** Facilitar la búsqueda de unidades mediante el dictado por voz natural en la barra principal.
- **Precondiciones:** El dispositivo del usuario debe contar con micrófono y permisos otorgados en el navegador.
- **Disparador:** El usuario presiona el ícono de micrófono en el componente `SearchBar`.
- **Flujo Principal:**
  1. El sistema solicita acceso al hardware de micrófono y activa el reconocimiento de la Web Speech API en idioma español (`es-AR`).
  2. El botón de micrófono muestra una animación pulsante indicando que el sistema está escuchando.
  3. El usuario dicta el término de búsqueda (ej: *"Toyota Hilux"* o *"automático"*).
  4. La API transcribe en tiempo real las palabras detectadas y las vuelca en el input de búsqueda.
  5. Al detectar silencio prolongado o finalizar el dictado, el sistema dispara automáticamente el formulario de búsqueda.
  6. El catálogo se filtra mostrando los vehículos coincidentes.
- **Flujos Alternativos:**
  - *FA-01 (Navegador no compatible con Web Speech API):* El sistema oculta elegantemente el botón de micrófono o muestra un mensaje informando que el navegador no soporta dictado directo.
  - *FA-02 (Permiso de micrófono denegado):* El sistema cancela el estado de escucha y emite una notificación para que el usuario habilite el acceso en la configuración de su navegador.
- **Postcondiciones:** El término dictado queda registrado en la barra y el catálogo refleja los resultados correspondientes.

---

### CU-03: Visualizar Ficha Técnica y Galería Multimedia
- **Identificador:** CU-03
- **Nombre:** Visualizar Ficha Técnica y Galería Multimedia del Vehículo
- **Actores:** Visitante / Cliente (Primario), Cloudflare R2 CDN (Secundario).
- **Propósito:** Mostrar los detalles mecánicos, equipamiento, opciones bimonetarias y galería completa de fotos de una unidad seleccionada.
- **Precondiciones:** El vehículo seleccionado se encuentra publicado en el catálogo.
- **Disparador:** El usuario hace clic sobre una tarjeta de vehículo o accede directamente a `/auto/:id`.
- **Flujo Principal:**
  1. El cliente inicia la navegación a `/auto/:id`. Si el auto proviene de una tarjeta previa, viaja precargado en `location.state.auto`.
  2. El hook `useAutoDetail` detecta los datos en memoria y renderiza la ficha de inmediato (0 ms percibidos), sin mostrar pantalla esqueleto (skeleton).
  3. Se inyecta en el documento el marcado estructurado SEO `schema.org/Car`.
  4. En segundo plano, se efectúa la petición `GET /api/autos/:id/fotos` para obtener el listado integral de fotografías de alta resolución.
  5. El usuario visualiza la galería deslizable y la descripción comercial detallada.
  6. Si el usuario hace clic sobre una fotografía, se abre el modal inmersivo a pantalla completa `CarLightbox`, activando el aislamiento de desplazamiento (`useScrollIsolation`).
- **Flujos Alternativos:**
  - *FA-01 (Acceso directo por URL sin caché previa):* `useAutoDetail` consulta `/api/autos/:id` mientras presenta transitoriamente el componente `CarDetailSkeleton`.
  - *FA-02 (Vehículo inexistente o vendido):* El sistema muestra un mensaje de vehículo no disponible con botón para regresar al catálogo principal.
- **Postcondiciones:** El usuario accede a la información exhaustiva de la unidad y puede activar el contacto por WhatsApp.

---

### CU-04: Compartir Vehículo en Redes Sociales (OpenGraph)
- **Identificador:** CU-04
- **Nombre:** Compartir Vehículo en Redes Sociales (OpenGraph)
- **Actores:** Visitante / Cliente (Primario), Bots de WhatsApp/Facebook/Twitter (Secundarios), `/api/og-preview` (Sistema).
- **Propósito:** Permitir al usuario compartir un auto en redes y garantizar que los rastreadores automáticos generen previsualizaciones atractivas (Rich Snippets).
- **Precondiciones:** El vehículo posee datos de marca, modelo, precio y al menos una fotografía.
- **Disparador:** El usuario pulsa el botón "Compartir" o copia y pega el enlace del vehículo en un chat de WhatsApp o red social.
- **Flujo Principal:**
  1. El usuario presiona el botón "Compartir" en la ficha del auto.
  2. Si el navegador soporta `navigator.share()`, se despliega el menú nativo del sistema operativo; en caso contrario, se copia la URL al portapapeles y se emite un Toast confirmatorio.
  3. Al enviar el enlace a través de WhatsApp o redes, el bot rastreador (User-Agent correspondiente) solicita la URL `/auto/:id`.
  4. La regla condicional de `vercel.json` intercepta al bot y reescribe la petición hacia `/api/og-preview.js?id=:id`.
  5. El servidor Serverless entrega un HTML optimizado con etiquetas `og:title`, `og:description` y `og:image` (apuntando a la CDN de Cloudflare R2).
  6. La red social renderiza la tarjeta enriquecida con foto grande, título y precio del auto.
- **Postcondiciones:** El destinatario del mensaje visualiza una ficha previa profesional del auto antes de hacer clic.

---

### CU-05: Contactar al Asesor Comercial vía WhatsApp
- **Identificador:** CU-05
- **Nombre:** Contactar al Asesor Comercial vía WhatsApp
- **Actores:** Visitante / Cliente (Primario), Miguel / Titular (Receptor Humano), WhatsApp Web / App (Sistema Externo).
- **Propósito:** Canalizar el interés del cliente directamente hacia una conversación humana con el titular de Centronea.
- **Precondiciones:** El cliente cuenta con WhatsApp instalado o acceso a WhatsApp Web.
- **Disparador:** El usuario presiona el botón de WhatsApp en la tarjeta, en la ficha de detalle, o en una recomendación de CentroAI.
- **Flujo Principal:**
  1. El sistema recupera el número comercial configurado en la base de datos (`whatsapp_phone` o `agency_phone`).
  2. Se construye un enlace universal `https://wa.me/<numero>?text=<mensaje_url_encoded>`.
  3. El mensaje se precarga automáticamente con los datos específicos del vehículo (ej: *"Hola, estoy interesado en el Toyota Corolla 2022 que vi en Centronea..."*).
  4. El navegador abre la aplicación de WhatsApp o la versión web en una pestaña independiente.
  5. El cliente confirma el envío del mensaje prediseñado a Miguel.
- **Postcondiciones:** Se establece un canal de comunicación directo y humano entre el cliente y el titular de la concesionaria.

---

### CU-06: Consultar a CentroAI en Modo Chat Escrito
- **Identificador:** CU-06
- **Nombre:** Consultar a CentroAI en Modo Chat Escrito
- **Actores:** Visitante / Cliente (Primario), CentroAI Engine (Secundario), Upstash Redis / Neon DB (Infraestructura).
- **Propósito:** Brindar asesoramiento comercial automatizado en lenguaje natural sobre stock, financiación y proceso de compra.
- **Precondiciones:** El usuario se encuentra en el sitio web y no ha excedido la cuota de peticiones (Rate Limit).
- **Disparador:** El usuario abre el widget de CentroAI y escribe o dicta una consulta.
- **Flujo Principal:**
  1. El usuario abre la ventana de chat y envía una consulta (o selecciona una sugerencia rápida).
  2. `useChatAgent` incorpora el mensaje al historial local y despacha un `POST /api/chat` con el arreglo de mensajes.
  3. El servidor valida la petición con esquemas Zod y consulta a Upstash Redis para asegurar que la IP no supere 10 mensajes/minuto.
  4. `chatService` recupera el stock vigente (excluyendo vehículos vendidos) y la guía comercial de Neon DB (aprovechando la caché de 60s en RAM).
  5. Se ensambla el prompt del sistema incorporando las reglas de negocio, tono rioplatense y stock actual.
  6. Se invoca al modelo de IA primario (Google Gemini 2.5 Flash) solicitando un stream de texto chunked.
  7. El servidor responde con cabeceras `Content-Type: text/plain` y comienza a transmitir fragmentos de texto en tiempo real.
  8. El cliente lee el stream con `ReadableStream` y refresca progresivamente el contenido del mensaje a 60fps.
  9. Al cerrarse el stream HTTP, el servidor ejecuta la auditoría de riesgos mediante `waitUntil` y persiste el registro en la tabla `chat_logs`.
  10. En el cliente, los enlaces internos a vehículos se convierten en botones interactivos de navegación y las derivaciones justificadas muestran el botón de WhatsApp con Miguel.
- **Flujos Alternativos:**
  - *FA-01 (Falla del modelo primario):* Si Gemini agota su cuota o responde con error, el servicio backend conmuta automáticamente a Groq (Llama 3.3 70B) sin que el usuario perciba la contingencia.
  - *FA-02 (Rate limit superado - HTTP 429):* El sistema informa con cortesía que se ha alcanzado el límite de consultas y ofrece el botón directo de WhatsApp.
  - *FA-03 (Usuario detiene la respuesta):* El usuario pulsa "Detener respuesta"; se cancela el `AbortController` y se conserva el texto emitido hasta el momento.
- **Postcondiciones:** La respuesta queda renderizada en pantalla y la interacción es registrada en la base de datos para auditoría.

---

### CU-07: Conversar con CentroAI en Modo LIVE (Manos Libres)
- **Identificador:** CU-07
- **Nombre:** Conversar con CentroAI en Modo LIVE (Manos Libres)
- **Actores:** Visitante / Cliente (Primario), CentroAI Engine (Secundario), Motores de Audio (Web Speech, MsEdgeTTS, Web Audio API).
- **Propósito:** Sostener una conversación verbal continua y fluida por voz natural sin requerir el teclado.
- **Precondiciones:** Dispositivo con micrófono habilitado y soporte de audio en el navegador.
- **Disparador:** El usuario presiona el botón "CentroAI LIVE" o el ícono de orbe holográfico.
- **Flujo Principal:**
  1. Se abre el modal inmersivo a pantalla completa `CentroAILiveModal` con aislamiento de scroll (`useScrollIsolation`).
  2. El hook `useLiveSession` inicializa el hardware de audio con supresión de ruido y cancelación de eco, e inicia el orbe animado en estado `escuchando`.
  3. El usuario formula verbalmente su consulta en lenguaje natural.
  4. El detector de actividad de voz (VAD) identifica la alocución y detecta el cierre de turno ante una pausa de 650–750 ms.
  5. La transcripción se envía a `/api/chat` con `sessionId: "live-voice-session"`.
  6. El orbe pasa a estado `pensando`. El backend genera una respuesta concisa de voz (máximo 35 palabras, sin markdown).
  7. **Pipelining por oraciones:** Apenas el LLM emite la primera frase, `neuralSpeechPlayer` despacha la solicitud a `/api/tts?text=...&voice=es-AR-TomasNeural`.
  8. El orbe pasa a estado `hablando` y comienza a reproducir la primera oración en ~1.1 segundos.
  9. Mientras suena la primera oración, las frases subsecuentes se descargan y decodifican en memoria RAM (AudioBuffers FIFO), garantizando una reproducción continua sin baches.
  10. Al concluir la locución, el sistema regresa automáticamente al estado `escuchando`, listo para la réplica del usuario.
- **Flujos Alternativos:**
  - *FA-01 (Interrupción por el usuario):* Si el usuario comienza a hablar mientras el orbe está en estado `hablando`, el detector de audio detiene la reproducción instantáneamente, aborta las descargas pendientes y regresa a `escuchando`.
  - *FA-02 (Fallo en MsEdgeTTS):* El endpoint `/api/tts` conmuta automáticamente al motor de respaldo de Google TTS.
- **Postcondiciones:** La interacción verbal finaliza cuando el usuario cierra el modal, liberando los recursos de hardware y audio.

---

### CU-08: Iniciar Sesión en el Panel Administrativo
- **Identificador:** CU-08
- **Nombre:** Iniciar Sesión en el Panel Administrativo
- **Actores:** Administrador / Miguel (Primario), API `/api/login` (Sistema).
- **Propósito:** Autenticar de forma segura al titular de la concesionaria antes de permitir acceso a funciones de gestión privada.
- **Precondiciones:** El administrador conoce las credenciales maestras configuradas en el entorno.
- **Disparador:** El usuario accede a la ruta `/login` o presiona "Acceso Admin" e ingresa usuario y contraseña.
- **Flujo Principal:**
  1. El administrador completa los campos de usuario y contraseña y envía el formulario.
  2. El cliente despacha un `POST /api/login` validado por esquemas Zod.
  3. El backend verifica el rate limiter de autenticación (máximo 5 intentos por minuto por IP).
  4. Se comparan las credenciales con las variables de entorno utilizando `crypto.timingSafeEqual` sobre hashes SHA-256 para neutralizar ataques de temporización.
  5. Si coinciden, se genera un JSON Web Token (JWT) firmado con algoritmo `HS256` mediante la librería `jose`, con tiempo de expiración definido.
  6. La API responde con éxito entregando el token JWT.
  7. El cliente almacena el token en `sessionStorage` y redirige automáticamente al usuario al `/admin`.
- **Flujos Alternativos:**
  - *FA-01 (Credenciales inválidas):* El servidor introduce un retardo artificial de seguridad y responde con HTTP 401. El cliente presenta un mensaje de error sin revelar qué campo falló.
  - *FA-02 (Exceso de intentos - Fuerza Bruta):* El servidor responde con HTTP 429 (`Too Many Requests`) con cabecera `Retry-After: 60`.
- **Postcondiciones:** El administrador obtiene una sesión autenticada que le permite ejecutar operaciones privilegiadas en el backend.

---

### CU-09: Gestionar Inventario de Vehículos (CRUD y Multimedia)
- **Identificador:** CU-09
- **Nombre:** Gestionar Inventario de Vehículos (CRUD y Multimedia)
- **Actores:** Administrador / Miguel (Primario), Cloudflare R2 / Neon DB (Secundarios).
- **Propósito:** Permitir el alta, modificación, eliminación y gestión de fotografías de las unidades del catálogo.
- **Precondiciones:** Sesión administrativa activa (JWT válido).
- **Disparador:** El administrador selecciona "Nuevo Vehículo", edita una unidad existente o elimina un registro en `/admin`.
- **Flujo Principal:**
  1. **Para Alta / Modificación:**
     a. El administrador abre el formulario de auto (`AutoForm`).
     b. Completa o actualiza los datos técnicos y comerciales (marca, modelo, año, kilometraje, precios, estado y equipamiento).
     c. Selecciona nuevas fotografías desde su dispositivo.
     d. El navegador procesa y comprime las imágenes mediante Canvas a formato WebP/JPG optimizado.
     e. El cliente envía las fotos comprimidas a `/api/upload`, que las deposita en el bucket de Cloudflare R2 vía S3 SDK.
     f. El administrador organiza las fotos visualmente mediante Drag-and-Drop (`@dnd-kit`).
     g. Se envía la solicitud `POST /api/autos` (alta) o `PUT /api/autos/:id` (edición) con el token JWT.
     h. El backend valida el payload con Zod, impacta la base de datos Neon y purga de inmediato la memoria RAM de catálogo (`invalidateCatalogCache()`).
  2. **Para Eliminación:**
     a. El administrador presiona el botón eliminar y confirma la acción en el modal `DeleteCarModal`.
     b. El cliente envía `DELETE /api/autos/:id`.
     c. El backend borra el registro de Neon, elimina los objetos correspondientes en Cloudflare R2 e invalida la caché local.
- **Flujos Alternativos:**
  - *FA-01 (Fallo de validación Zod):* Si faltan campos requeridos o los rangos numéricos son erróneos, se señalan visualmente los campos en el formulario.
- **Postcondiciones:** La base de datos refleja la mutación y la caché perimetral se actualiza en el siguiente ciclo SWR.

---

### CU-10: Cargar Vehículo Asistido por IA (AI Car Creator)
- **Identificador:** CU-10
- **Nombre:** Cargar Vehículo Asistido por IA (AI Car Creator)
- **Actores:** Administrador / Miguel (Primario), Endpoint `/api/parse-car` (Sistema), LLM Engine (Gemini/Groq).
- **Propósito:** Permitir al administrador cargar fichas de vehículos mediante el dictado de audio o la escritura de texto informal sin completar campos manualmente.
- **Precondiciones:** Sesión administrativa iniciada y acceso a micrófono o teclado.
- **Disparador:** El administrador abre el modal "Carga con IA" (`AdminAICreator`) en el panel de administración.
- **Flujo Principal:**
  1. El administrador presiona el botón de micrófono y dicta los datos del vehículo (ej: *"Cargame una Ford Ranger XLT 2021 automática con 45000 km, precio 28500 dólares, impecable estado único dueño"*).
  2. La Web Speech API transcribe el audio al instante; en caso de falta de soporte, el audio se envía a `/api/transcribe`.
  3. El texto transcripto y el estado actual del formulario se despachan a `POST /api/parse-car`.
  4. El backend invoca al modelo de IA con un prompt extractor estructurado que identifica marca, modelo, año, kilometraje, precios, estado (asigna "Usado" o "Nuevo" con lógica contextual) y genera una descripción atractiva con emojis y viñetas.
  5. El modelo retorna un JSON estricto y un mensaje personalizado en `respuestaAsistente`.
  6. El cliente precarga automáticamente todos los campos del formulario con los valores extraídos.
  7. Si faltaba algún dato prioritario (ej. el precio o el año), la IA consulta amablemente a Miguel en la interfaz para que lo complete.
  8. Miguel revisa los datos, adjunta las fotos y confirma la creación del vehículo.
- **Postcondiciones:** El vehículo queda registrado en el inventario con datos estructurados y descripción profesional.

---

### CU-11: Gestionar Configuración Global (Cotización USD y Carrusel)
- **Identificador:** CU-11
- **Nombre:** Gestionar Configuración Global (Cotización USD y Carrusel)
- **Actores:** Administrador / Miguel (Primario), Endpoint `/api/config` (Sistema).
- **Propósito:** Actualizar la tasa cambiaria del dólar oficial/paralelo y seleccionar los autos destacados de la portada.
- **Precondiciones:** Sesión administrativa iniciada.
- **Disparador:** El administrador pulsa "Dólar / Cotización" o "Carrusel Hero" en el encabezado administrativo.
- **Flujo Principal:**
  1. Para cotización cambiaria:
     a. El administrador ingresa el nuevo valor numérico del Dólar (ej: `1420`) en `RateConfigModal`.
     b. El cliente envía `PUT /api/config` con `{ clave: "usd_to_ars_rate", valor: "1420" }`.
     c. El backend persiste el cambio en la tabla `configuracion` e invalida la caché en RAM (`invalidateConfigCache()`).
     d. El `ConfigContext` del frontend propaga la nueva cotización a todos los componentes de la aplicación.
  2. Para el carrusel Hero:
     a. El administrador abre `CarouselConfigModal` y marca/desmarca los vehículos deseados.
     b. Se actualiza la configuración persistente en Neon DB.
     c. El carrusel de portada actualiza la rotación de unidades destacadas.
- **Postcondiciones:** Toda la plataforma opera con la nueva cotización y el carrusel de portada refleja los autos seleccionados.

---

### CU-12: Gestionar Guía Comercial del Asistente Virtual
- **Identificador:** CU-12
- **Nombre:** Gestionar Guía Comercial del Asistente Virtual
- **Actores:** Administrador / Miguel (Primario), Endpoint `/api/config` (Sistema).
- **Propósito:** Personalizar las directivas comerciales, tasas de interés, promociones y políticas que CentroAI utiliza en sus conversaciones.
- **Precondiciones:** Sesión administrativa iniciada.
- **Disparador:** El administrador hace clic en "CentroAI (Asesor IA)" en el panel de control.
- **Flujo Principal:**
  1. El sistema recupera el texto actual de `agent_business_guide` desde Neon DB y lo despliega en el modal `AgentPromptModal`.
  2. Miguel modifica las pautas (ej. cambia el porcentaje de anticipo o agrega una política de garantía especial).
  3. El administrador pulsa "Guardar Guía Comercial".
  4. El cliente envía `PUT /api/config` con la nueva guía.
  5. El backend actualiza la clave en Neon DB e invalida la caché de contexto del agente (`invalidateConfigCache()`).
  6. Las siguientes consultas a CentroAI incorporan de inmediato las nuevas directivas de atención.
- **Postcondiciones:** La base de conocimiento de CentroAI queda actualizada sin necesidad de redeployar código ni reiniciar servidores.

---

### CU-13: Consultar Reportes Analíticos de Métricas (Looker Studio)
- **Identificador:** CU-13
- **Nombre:** Consultar Reportes Analíticos de Métricas (Looker Studio)
- **Actores:** Administrador / Miguel (Primario), Google Looker Studio (Sistema Externo).
- **Propósito:** Visualizar gráficos estadísticos de visitas, vehículos más consultados y rendimiento comercial.
- **Precondiciones:** Sesión administrativa iniciada.
- **Disparador:** El administrador hace clic en "Ver Informe" en el panel de control (`/admin/reporte`).
- **Flujo Principal:**
  1. El sistema valida la sesión con `useAdminAuth` y monta la vista `AdminReport.jsx`.
  2. Se renderiza un contenedor con relación de aspecto adaptable (`aspect-[16/9]`) embebiendo de forma segura el informe de Google Looker Studio mediante iframe sandboxeado.
  3. Miguel interactúa con los filtros de fecha y métricas analíticas del dashboard interactivo.
- **Postcondiciones:** El titular analiza el rendimiento comercial y toma decisiones informadas sobre precios y stock.

---

## 7. Diagramas de Secuencia (UML)

### DS-01: Consulta de Catálogo con Caché Multicapa de 5 Niveles

```mermaid
sequenceDiagram
    autonumber
    actor C as Cliente (Navegador)
    participant SWR as sessionStorage (Capa 1)
    participant CDN as Vercel Edge CDN (Capa 2)
    participant RAM as Serverless RAM (Capa 3)
    participant DB as Neon PostgreSQL (Capa 4)
    participant R2 as Cloudflare R2 (Capa 5)

    C->>SWR: 1. Comprobar caché local de catálogo
    alt Datos en sessionStorage
        SWR-->>C: 2. Retornar vehículos en memoria (0 ms)
        Note over C: Renderizado instantáneo sin Skeleton
    end

    C->>CDN: 3. GET /api/autos (URL Normalizada)
    alt Cache Hit en Edge (s-maxage / SWR activo)
        CDN-->>C: 4. Retornar JSON del catálogo (~15-25 ms)
    else Cache Miss o Revalidación
        CDN->>RAM: 5. Invocar función Serverless
        alt Datos en RAM (TTL 15 min)
            RAM-->>CDN: 6. Retornar catálogo en memoria (0.01 ms)
        else RAM Expirada / Función Fría
            RAM->>DB: 7. Consulta SQL optimizada (B-Tree + Portada fotos)
            DB-->>RAM: 8. Filas de autos (~100-150 ms)
            RAM-->>CDN: 9. JSON con cabeceras s-maxage=120, SWR=86400
        end
        CDN-->>C: 10. Respuesta HTTP JSON final
    end

    C->>SWR: 11. Actualizar sessionStorage en segundo plano
    C->>R2: 12. GET /fotos/... (Portadas con priority=true / eager)
    R2-->>C: 13. Entrega de imágenes WebP inmutables (Cache 1 año, $0 Egress)
```

---

### DS-02: Consulta Conversacional CentroAI con Streaming y Fallback

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario / Visitante
    participant UI as ChatWindow / useChatAgent
    participant API as /api/chat (Serverless)
    participant REDIS as Upstash Redis
    participant DB as Neon DB (Stock & Config)
    participant GEMINI as Google Gemini (Primario)
    participant GROQ as Groq Llama 3.3 (Fallback)

    U->>UI: 1. Envía mensaje ("Busco camioneta 4x4")
    UI->>API: 2. POST /api/chat { messages, sessionId }
    API->>REDIS: 3. Validar cuota por IP (Sliding Window)
    REDIS-->>API: 4. Permitido (< 10 req/min)
    API->>DB: 5. Obtener stock vigente (no vendidos) y guía comercial
    DB-->>API: 6. Retorna catálogo filtrado y políticas
    API->>API: 7. Construir System Prompt contextualizado

    alt Intento con Proveedor Primario
        API->>GEMINI: 8. generateStream(Gemini 2.5 Flash)
        alt Gemini Operativo
            GEMINI-->>API: 9. Stream de fragmentos (tokens)
        else Error de Cuota o Timeout
            GEMINI-->>API: 9a. Error / Cuota Excedida
            API->>GROQ: 9b. generateStream(Llama 3.3 70B Versatile)
            GROQ-->>API: 9c. Stream de fragmentos de respaldo
        end
    end

    loop Por cada fragmento de texto generado
        API-->>UI: 10. HTTP Chunked Stream (Transfer-Encoding: chunked)
        UI-->>U: 11. Render progresivo en pantalla vía rAF (60 fps)
    end

    API-->>UI: 12. Fin del Stream (Cierre HTTP)
    Note over API: Tarea Asíncrona (waitUntil)
    API->>API: 13. Analizar respuesta (detectar riskFlag)
    API->>DB: 14. INSERT INTO chat_logs (IP, mensaje, respuesta, modelo)
```

---

### DS-03: Sesión CentroAI LIVE con Pipelining de Audio por Oraciones

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuario (Voz)
    participant LIVE as CentroAILiveModal / useLiveSession
    participant VAD as Detector de Voz / Web Speech
    participant CHAT as /api/chat (mode: 'live')
    participant TTS as /api/tts (msedge-tts)
    participant AUDIO as Web Audio API (AudioBuffer Queue)

    U->>LIVE: 1. Inicia CentroAI LIVE (Micrófono activo)
    Note over LIVE: Estado: "escuchando" (Orbe animado)
    U->>VAD: 2. Habla ("¿Tienen Corolla y qué garantía tiene?")
    VAD->>VAD: 3. Detecta fin de frase (Pausa 650-750 ms)
    Note over LIVE: Estado: "pensando"

    VAD->>CHAT: 4. POST /api/chat { mode: 'live', messages }
    CHAT-->>LIVE: 5. Stream de tokens del LLM (conciso, sin markdown)

    loop Pipelining por Oraciones (Sentence Splitting)
        LIVE->>LIVE: 6. Detecta cierre de 1ª oración ("Tenemos un Corolla 2022 con 3 meses de garantía en motor y caja.")
        LIVE->>TTS: 7. GET /api/tts?text=Oración1&voice=es-AR-TomasNeural
        TTS-->>AUDIO: 8. Retorna MP3 sintetizado (~300 ms)
        Note over LIVE: Estado: "hablando" (~1.1s latencia total)
        AUDIO->>U: 9. Reproducción física de Oración 1
        Note over LIVE,AUDIO: Mientras suena Oración 1, se descarga y prepara Oración 2 en RAM
    end

    AUDIO-->>LIVE: 10. Concluye la reproducción de todas las oraciones
    Note over LIVE: Estado: "escuchando" (Turno devuelto al usuario)
```

---

### DS-04: Alta y Optimización de Vehículo con Carga a Cloudflare R2

```mermaid
sequenceDiagram
    autonumber
    actor A as Administrador (Miguel)
    participant UI as AutoForm / ImageManager
    participant CANVAS as HTML5 Canvas (Compresor Cliente)
    participant UPLOAD as /api/upload
    participant R2 as Cloudflare R2 Bucket
    participant API as /api/autos
    participant DB as Neon PostgreSQL
    participant RAM as Memoria RAM Backend

    A->>UI: 1. Carga fotos de alta resolución desde disco
    loop Por cada imagen seleccionada
        UI->>CANVAS: 2. Redimensionar y convertir a WebP/JPG (Calidad 0.85)
        CANVAS-->>UI: 3. Blob comprimido (~300 KB vs 8 MB original)
        UI->>UPLOAD: 4. POST /api/upload (FormData + JWT)
        UPLOAD->>R2: 5. PutObjectCommand (AWS S3 SDK)
        R2-->>UPLOAD: 6. Objeto persistido exitosamente
        UPLOAD-->>UI: 7. Retorna URL pública inmutable (Cloudflare CDN)
    end

    A->>UI: 8. Reordena fotos con Drag-and-Drop y completa datos
    A->>UI: 9. Pulsa "Guardar Vehículo"
    UI->>API: 10. POST /api/autos (JSON del auto + fotos ordenadas + JWT)
    API->>API: 11. Validación estricta con autoInputSchema (Zod)
    API->>DB: 12. INSERT INTO autos (...) VALUES (...)
    DB-->>API: 13. Registro confirmado con UUID generado
    API->>RAM: 14. invalidateCatalogCache() (Purga inmediata de RAM)
    API-->>UI: 15. HTTP 201 Created
    UI-->>A: 16. Notificación Toast de éxito y redirección al inventario
```

---

### DS-05: Parseo y Creación Asistida por Voz/Texto (parse-car)

```mermaid
sequenceDiagram
    autonumber
    actor A as Administrador (Miguel)
    participant MODAL as AdminAICreator Modal
    participant API as /api/parse-car
    participant AI as Gemini / Groq LLM Engine
    participant FORM as AutoForm (Campos del Vehículo)

    A->>MODAL: 1. Dicta instrucción ("Cargá Hilux SRV 2021 automática con 60000 km a 32000 dólares")
    MODAL->>API: 2. POST /api/parse-car { text, currentState, JWT }
    API->>API: 3. Inyecta prompt especializado con reglas automotrices y normalización
    API->>AI: 4. generateText({ model, prompt, temperature: 0.2 })
    AI-->>API: 5. Retorna JSON estructurado { marca, modelo, anio, km, precio, estado, descripcion, respuestaAsistente }
    API-->>MODAL: 6. HTTP 200 { result: extractedData }
    MODAL->>FORM: 7. Aplica datos extraídos sobre el estado de la ficha
    MODAL-->>A: 8. Muestra "respuestaAsistente" ("Cargué la Hilux 2021 a 32.000 USD. ¿Querés agregar equipamiento adicional?")
    A->>FORM: 9. Revisa los datos, adjunta fotos y confirma el alta
```

---

### DS-06: Autenticación Administrativa Defensiva y Protección Anti-Fuerza Bruta

```mermaid
sequenceDiagram
    autonumber
    actor A as Administrador
    participant LOGIN as Login.jsx
    participant API as /api/login
    participant REDIS as Upstash Redis (Rate Limiter)
    participant CRYPTO as Node.js crypto (Timing-Safe)
    participant JWT as Librería jose (JWT Signer)

    A->>LOGIN: 1. Ingresa usuario y contraseña
    LOGIN->>API: 2. POST /api/login { username, password }
    API->>REDIS: 3. checkLoginRateLimit(IP)
    alt Más de 5 intentos en 1 minuto
        REDIS-->>API: 4. Límite excedido
        API-->>LOGIN: 5. HTTP 429 Too Many Requests (Retry-After: 60)
        LOGIN-->>A: 6. Mensaje de bloqueo temporal
    else Cuota dentro de límites
        REDIS-->>API: 7. Intento permitido
        API->>CRYPTO: 8. Generar digests SHA-256 de usuario y contraseña
        API->>CRYPTO: 9. crypto.timingSafeEqual(hashRecibido, hashEsperado)
        alt Credenciales Incorrectas
            CRYPTO-->>API: 10. Falso (No coinciden)
            API-->>LOGIN: 11. HTTP 401 Unauthorized (Credenciales inválidas)
            LOGIN-->>A: 12. Notificación de error de acceso
        else Credenciales Correctas
            CRYPTO-->>API: 13. Verdadero (Coinciden)
            API->>JWT: 14. SignJWT({ role: 'admin' }) con clave secreta
            JWT-->>API: 15. Token JWT firmado
            API-->>LOGIN: 16. HTTP 200 { token, user: 'admin' }
            LOGIN->>LOGIN: 17. sessionStorage.setItem('adminToken', token)
            LOGIN-->>A: 18. Redirección automática al panel /admin
        end
    end
```

---

## 8. Diagramas de Clases y Arquitectura de Datos

### 8.1. Arquitectura en Capas (Clean Architecture Frontend & Backend)

```mermaid
flowchart TD
    subgraph "Capa de Presentación (Frontend SPA)"
        UI["Componentes Visuales\n(Home, CarDetail, AdminPanel, ChatWindow)"]
        HOOKS["Controladores de Interfaz (Custom Hooks)\n(useAutosCatalog, useAutoDetail, useChatAgent, useLiveSession)"]
        SERVICES_FE["Servicios de Audio & Red Frontend\n(neuralSpeechPlayer, audioRecorder, apiClient)"]
    end

    subgraph "Capa de Aplicación y Ruteo (Backend Serverless)"
        ROUTER["Enrutador Unificado\n(apiHandler.js + createRouter)"]
        SCHEMAS["Esquemas de Validación\n(Zod: autoSchemas, chatSchemas, authSchemas)"]
        SERVICES_BE["Servicios de Dominio Backend\n(chatService, storageService, aiModelRegistry)"]
    end

    subgraph "Capa de Acceso a Datos e Infraestructura"
        REPOS["Repositorios de Datos\n(autosRepository, configRepository, chatLogsRepository)"]
        NEON[("Neon PostgreSQL Serverless")]
        R2[("Cloudflare R2 Object Storage")]
        REDIS[("Upstash Redis Cloud")]
    end

    UI --> HOOKS
    HOOKS --> SERVICES_FE
    SERVICES_FE --> ROUTER
    ROUTER --> SCHEMAS
    ROUTER --> SERVICES_BE
    SERVICES_BE --> REPOS
    REPOS --> NEON
    SERVICES_BE --> R2
    ROUTER --> REDIS
```

### 8.2. Diagrama de Clases y Contratos de Dominio

```mermaid
classDiagram
    class AutoCatalogItem {
        +UUID id
        +String marca
        +String modelo
        +Integer anio
        +Integer kilometros
        +Decimal precio
        +Decimal precio_ars
        +String descripcion
        +CarState estado
        +String[] fotos
        +Integer fotos_total
        +Boolean hasMultiplePhotos
        +String primaryPhoto
        +Date creado_en
    }

    class CarState {
        <<enumeration>>
        Nuevo
        Usado
        Reservado
        Vendido
    }

    class Configuracion {
        +String clave
        +String valor
        +Date actualizado_en
        +static getRate() Decimal
        +static getHeroCarousel() String[]
        +static getAgentGuide() String
    }

    class ChatMessage {
        +String id
        +Role role
        +String content
        +Date timestamp
    }

    class Role {
        <<enumeration>>
        user
        assistant
        system
    }

    class ChatLog {
        +Integer id
        +String ip
        +String session_id
        +String user_message
        +String ai_response
        +String model_used
        +Boolean risk_flag
        +JSON metadata
        +Date creado_en
    }

    class LiveSessionState {
        <<enumeration>>
        listening
        thinking
        speaking
        muted
        idle
    }

    class AudioPlaybackOptions {
        +String voice
        +Function onStart
        +Function onEnd
        +Function onError
    }

    AutoCatalogItem --> CarState
    ChatMessage --> Role
```

### 8.3. Modelo de Datos Relacional (PostgreSQL Neon) e Índices

```mermaid
erDiagram
    autos {
        UUID id PK "DEFAULT gen_random_uuid()"
        TEXT marca "NOT NULL"
        TEXT modelo "NOT NULL"
        INTEGER anio "NOT NULL"
        INTEGER kilometros "Permite 0 para Nuevo"
        NUMERIC precio "Precio en USD"
        NUMERIC precio_ars "Precio en ARS"
        TEXT descripcion "Detalles y equipamiento"
        TEXT estado "DEFAULT 'Disponible'"
        JSONB fotos "DEFAULT '[]'::jsonb (URLs)"
        TIMESTAMP creado_en "DEFAULT CURRENT_TIMESTAMP"
    }

    configuracion {
        TEXT clave PK "Identificador único de parámetro"
        TEXT valor "NOT NULL (Valor serializado)"
        TIMESTAMP actualizado_en "DEFAULT CURRENT_TIMESTAMP"
    }

    chat_logs {
        SERIAL id PK "Identificador autonumérico"
        TEXT ip "Dirección IP del cliente"
        TEXT session_id "Identificador de sesión (web/live)"
        TEXT user_message "Último mensaje recibido"
        TEXT ai_response "Respuesta generada por el LLM"
        TEXT model_used "Proveedor y modelo utilizado"
        BOOLEAN risk_flag "Indicador de alerta o violación de prompt"
        JSONB metadata "Metadatos, motivos y stock disponible"
        TIMESTAMP creado_en "DEFAULT CURRENT_TIMESTAMP"
    }
```

#### Definición Formal de Tablas e Índices SQL
```sql
-- 1. Tabla de Inventario de Vehículos
CREATE TABLE IF NOT EXISTS autos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    marca TEXT NOT NULL,
    modelo TEXT NOT NULL,
    anio INTEGER NOT NULL,
    kilometros INTEGER, -- Permite 0 para vehículos 'Nuevo'
    precio NUMERIC,     -- Valor de lista en Dólares Estadounidenses (USD)
    precio_ars NUMERIC, -- Valor de lista en Pesos Argentinos (ARS)
    descripcion TEXT,
    estado TEXT DEFAULT 'Disponible', -- 'Disponible', 'Nuevo', 'Usado', 'Reservado', 'Vendido'
    fotos JSONB DEFAULT '[]'::jsonb,  -- Arreglo ordenado de URLs de fotos
    creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2. Tabla de Configuración Global de la Plataforma
CREATE TABLE IF NOT EXISTS configuracion (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL,
    actualizado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Inserción de claves fundacionales obligatorias
INSERT INTO configuracion (clave, valor) VALUES 
    ('usd_to_ars_rate', '1450'),
    ('hero_carousel_car_ids', '[]'),
    ('whatsapp_phone', '5491100000000'),
    ('agent_business_guide', '')
ON CONFLICT (clave) DO NOTHING;

-- 3. Tabla de Logs y Auditoría del Agente Inteligente
CREATE TABLE IF NOT EXISTS chat_logs (
    id SERIAL PRIMARY KEY,
    ip TEXT,
    session_id TEXT,
    user_message TEXT,
    ai_response TEXT,
    model_used TEXT,
    risk_flag BOOLEAN DEFAULT FALSE,
    metadata JSONB DEFAULT '{}'::jsonb,
    creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Índices de Rendimiento para Búsqueda y Filtrado
CREATE INDEX IF NOT EXISTS idx_autos_estado ON autos (estado);
CREATE INDEX IF NOT EXISTS idx_autos_precio ON autos (precio);
CREATE INDEX IF NOT EXISTS idx_autos_precio_ars ON autos (precio_ars);
CREATE INDEX IF NOT EXISTS idx_autos_anio ON autos (anio);

-- Extensión y Consulta de Texto Completo Trigram
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_autos_search_trgm ON autos USING gin (
    (marca || ' ' || modelo || ' ' || COALESCE(anio::text, '')) gin_trgm_ops
);

-- Índice para Auditoría de Chat
CREATE INDEX IF NOT EXISTS idx_chat_logs_creado_en ON chat_logs (creado_en DESC);
CREATE INDEX IF NOT EXISTS idx_chat_logs_risk ON chat_logs (risk_flag) WHERE risk_flag = TRUE;
```

---

## 9. Matriz de Trazabilidad de Requisitos

Esta matriz vincula los Objetivos de Negocio, los Requisitos Funcionales, los Casos de Uso, los Componentes de Software y las Pruebas Automatizadas del sistema:

| Req. Negocio | Req. Funcional | Caso de Uso | Componentes & Módulos Implementados | Pruebas Unitarias Asociadas |
| :--- | :--- | :--- | :--- | :--- |
| **RN-OBJ-01** | RF-CAT-01, RF-CAT-06 | CU-01, CU-03 | `CatalogSection.jsx`, `CarCard.jsx`, `useAutosCatalog.js`, `useAutoDetail.js` | Cobertura en Vitest de esquemas de catálogo |
| **RN-OBJ-02** | RF-CAT-01, RF-ADM-06 | CU-01, CU-11 | `PriceDisplay.jsx`, `priceUtils.js`, `ConfigContext.jsx`, `api/config.js` | Pruebas de coerción y redondeo en `schemas.test.js` |
| **RN-OBJ-03** | RF-IA-03, RF-IA-06 | CU-06, CU-07 | `ChatAgent.jsx`, `ChatWindow.jsx`, `useLiveSession.js`, `api/chat.js`, `tts.js` | Pruebas de fallback y timeout de streaming |
| **RN-OBJ-04** | RF-ADM-04, RNF-PERF-01 | CU-09 | `ImageManager.jsx`, `storageService.js`, `api/upload.js`, Cloudflare R2 | Pruebas de validación de subida en `uploadSchemas.js` |
| **RN-POL-01** | RF-IA-04 | CU-06, CU-07 | `autosRepository.js`, `chatService.js`, `agentPrompt.js` | Cobertura de filtros de stock excluyendo `Vendido` |
| **RN-POL-02** | RF-ADM-06 | CU-11 | `autosRepository.js`, `configRepository.js` | Pruebas de regresión de cotización de respaldo |
| **RN-POL-03** | RF-CAT-01, RF-IA-04 | CU-01, CU-06 | `autosRepository.js` (`getAllAvailableCarsForAgent`) | Validación de exclusión de vehículos vendidos |
| **RN-FIN-01** | RF-IA-04 | CU-06, CU-07 | `agentPrompt.js`, `guia_asesor.txt`, `AgentPromptModal.jsx` | Validación de guardrails de financiación (año ≥ 2018) |
| **RN-GAR-01** | RF-IA-04 | CU-06, CU-07 | `agentPrompt.js`, `guia_asesor.txt` | Auditoría de respuestas sobre garantía de 3 meses |
| **RN-PER-01** | RF-IA-04 | CU-06, CU-07 | `agentPrompt.js`, `guia_asesor.txt` | Reglas de cotización previa y tasación presencial |
| **RN-ATE-01** | RF-IA-04, RF-IA-05 | CU-06, CU-07 | `ChatWindow.jsx`, `chatService.js` | Evaluación de autonomía de respuestas sin WhatsApp |
| **RN-ATE-02** | RF-CAT-05, RF-IA-03 | CU-05, CU-06 | `MiguelWhatsAppButton.jsx`, `ChatMessageItem.jsx` | Validación del protocolo de enlaces `whatsapp:miguel` |
| **RN-ADM-01** | RF-ADM-01, RNF-SEG-02 | CU-08 | `login.js`, `auth.js`, `useAdminAuth.js` | `tests/api/security.test.js`, `rateLimiter.test.js` |
| **RN-ADM-02** | RF-ADM-05 | CU-10 | `AdminAICreator.jsx`, `api/parse-car.js`, `aiModelRegistry.js` | Pruebas unitarias de parseo de fichas con Zod |

---

## 10. Plan de Consolidación Documental y Conclusiones

### 10.1. Estado de la Documentación Previa y Matriz de Migración
Antes de la elaboración de este documento maestro, la documentación de Centronea se hallaba distribuida en múltiples fuentes con diversos niveles de detalle técnico y de negocio. La siguiente tabla establece el estado de absorción de cada documento:

| Archivo de Origen | Estado de Consolidación | Contenido Absorbido en este Documento |
| :--- | :--- | :--- |
| `docs/especificaciones_y_requisitos.md` | **Totalmente Absorbido** | Secciones 1, 2, 3, 4 (Requisitos de negocio, funcionales, no funcionales y SOLID/GRASP). |
| `docs/arquitectura.md` | **Totalmente Absorbido** | Secciones 1.4, 4.1, 7, 8 (Stack, flujo de datos, esquemas de BD, políticas de caché y SEO). |
| `docs/chatbot-centronea.md` | **Totalmente Absorbido** | Secciones 3.2, 5.3, 6 (CU-06, CU-07), 7 (DS-02, DS-03) (Arquitectura completa de CentroAI, LIVE y TTS). |
| `docs/rendimiento_y_cache.md` | **Totalmente Absorbido** | Secciones 4.1, 7 (DS-01) (Normativas ISO/IEC 25010, RFC 9111, Web Vitals y caché de 5 niveles). |
| `docs/auditoria-ui-arquitectura.md` | **Totalmente Absorbido** | Secciones 4.5, 9 (Hallazgos de auditoría, trazabilidad y estado de calidad). |
| `docs/arquitectura.xml` / `.drawio` | **Totalmente Absorbido** | Secciones 1.4, 5, 7, 8 (Convertido formalmente a diagramas nativos Mermaid estándar). |
| `guia_asesor.txt` | **Totalmente Absorbido** | Secciones 2.2, 2.3, 2.4 (Políticas comerciales, financiación prendaria, garantías y permutas). |
| `README.md` | **Totalmente Absorbido** | Estructura de carpetas, guía de variables de entorno y comandos operativos de desarrollo. |

### 10.2. Hoja de Ruta para la Consolidación Definitiva (Siguiente Etapa)
Habiendo generado este documento maestro integral que unifica el 100% de los requisitos, casos de uso, secuencias, arquitectura y modelos de datos:
1. **Paso 1 (Aprobación de la Documentación Integral):** Validar con los interesados que este documento represente de forma fiel y exhaustiva la totalidad de los requisitos del sistema.
2. **Paso 2 (Actualización de Referencias en README.md):** Apuntar el README principal del proyecto hacia este documento maestro unificado como fuente única de la verdad técnica y de negocio.
3. **Paso 3 (Archivado / Deprecación de Archivos Parciales):** Trasladar los archivos aislados previos (`docs/especificaciones_y_requisitos.md`, `docs/arquitectura.md`, `docs/chatbot-centronea.md`, `docs/rendimiento_y_cache.md`, `docs/auditoria-ui-arquitectura.md`) a una carpeta de archivo histórico (`docs/archive/`) o reemplazarlos por redirecciones hacia este documento central, eliminando la duplicación y el riesgo de divergencia informativa.
4. **Paso 4 (Mantenimiento Continuo):** Toda nueva funcionalidad o alteración de reglas de negocio deberá registrarse y actualizarse directamente en esta especificación integral.

---
*Fin del Documento Integral de Especificaciones, Arquitectura y Requisitos de Centronea.*
