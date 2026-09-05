# Arquitectura de Centronea

Este documento describe la arquitectura y las decisiones de diseño del proyecto Centronea (Catálogo de venta de autos).

## Stack Tecnológico

El proyecto está dividido en un esquema _Serverless_ (sin servidor dedicado), aprovechando plataformas modernas para escalabilidad automática y bajo costo.

1.  **Frontend (Cliente):**
    *   **React + Vite:** Motor principal de la SPA (Single Page Application).
    *   **Tailwind CSS:** Framework de estilos utilitarios.
    *   **React Router DOM:** Manejo de rutas y navegación del cliente.
    *   **Host:** Vercel Edge Network.

2.  **Backend (API):**
    *   **Vercel Serverless Functions:** Ubicadas en la carpeta `api/`. Cada archivo `.js` es un endpoint independiente que se ejecuta bajo demanda.
    *   **Autenticación:** JWT (JSON Web Tokens) gestionado vía `jose` (optimizado para entornos Edge/Serverless).

3.  **Base de Datos (PostgreSQL):**
    *   **Neon:** PostgreSQL Serverless. Maneja las tablas `autos` (catálogo principal) y `configuracion` (parámetros del sistema como la cotización del dólar).
    *   **Driver:** `@neondatabase/serverless` para conexiones HTTP de baja latencia sin agotar el pool de conexiones.

4.  **Almacenamiento de Imágenes (Object Storage):**
    *   **Cloudflare R2:** Compatible con la API de Amazon S3. Almacena de forma permanente y sirve mediante su CDN global las fotos de los vehículos.
    *   **Librería:** `@aws-sdk/client-s3`.

## Flujo de la Aplicación

### Catálogo Público
1. El usuario entra a `centronea.com`. Vercel entrega el `index.html` estático (con etiquetas Open Graph básicas para SEO y WhatsApp).
2. React inicia (`src/main.jsx`) y hace una petición GET a `/api/autos`.
3. Vercel Serverless Function intercepta la petición.
    *   Si es pública (no admin), aplica cabeceras `Cache-Control: s-maxage=60, stale-while-revalidate=300`.
4. La función consulta a Neon DB, usando el `usd_to_ars_rate` de la tabla `configuracion` para ordenar los precios correctamente.
5. Se devuelven los datos JSON y las URLs de las fotos alojadas en Cloudflare R2.

### Panel de Administración (Gestión)
1. El administrador inicia sesión en `/admin` (petición a `/api/login`).
2. Se genera un JWT guardado en memoria/cliente.
3. Al crear o editar un auto con fotos:
    *   El navegador comprime la foto en el cliente (canvas a JPG/WebP).
    *   Se envía el archivo a `/api/upload`.
    *   El backend usa el AWS SDK S3 para subir la foto a Cloudflare R2 y retorna la URL pública.
4. El administrador actualiza el auto (`/api/autos/[id]`), guardando la URL definitiva de la foto en Neon DB.
5. El administrador puede cambiar la cotización del dólar dinámicamente mediante el modal del menú, lo que hace un PUT a `/api/config`.

## Esquema de Base de Datos

### Tabla `autos`
*   `id` (UUID o Serial) - PK
*   `marca` (Text)
*   `modelo` (Text)
*   `anio` (Int)
*   `kilometros` (Int)
*   `precio` (Numeric) - Precio original USD
*   `precio_ars` (Numeric) - Precio original ARS
*   `descripcion` (Text)
*   `estado` (Text)
*   `fotos` (JSONB) - Array de URLs públicas de Cloudflare R2

### Tabla `configuracion`
*   `clave` (Text) - PK (ej: `usd_to_ars_rate`)
*   `valor` (Text)
*   `actualizado_en` (Timestamp)

## Consideraciones de Rendimiento y Seguridad
*   **Caché (Edge):** El endpoint público implementa `stale-while-revalidate`, reduciendo las lecturas de Neon al 1% en picos de tráfico.
*   **Imágenes:** Se procesan en el navegador del cliente antes de subir a R2, reduciendo uso de ancho de banda y tiempos de espera.
*   **Seguridad:** Endpoints de API enmascaran errores 500 para evitar fuga de información. Se aplican cabeceras de seguridad estrictas en `vercel.json`. Rate limit artificial en login (500ms delay) previene ataques de fuerza bruta simples.
