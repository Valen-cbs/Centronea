# Centronea

Catálogo web de venta de autos moderno, optimizado y seguro. Desarrollado con React, Vite y Vercel Serverless Functions. 

Incluye una vista pública rápida para navegar vehículos y un panel privado seguro (basado en JWT) para gestionar publicaciones, fotos en la nube y la cotización de la moneda.

## Stack Tecnológico

- **Frontend:** React 19, Vite 6, Tailwind CSS, React Router.
- **Backend (API):** Vercel Serverless Functions (`/api/*`).
- **Base de Datos:** Neon Postgres Serverless (`@neondatabase/serverless`).
- **Almacenamiento (Object Storage):** Cloudflare R2 (Compatible con API AWS S3) para alojamiento de imágenes.
- **Autenticación:** JWT (JSON Web Tokens) gestionado vía `jose` en entorno Edge/Serverless.

## Funcionalidades Principales

- **Catálogo de alta disponibilidad:** Conectado a Neon PostgreSQL vía Vercel Functions.
- **Rendimiento Edge:** Caché público configurado con `stale-while-revalidate` para carga instantánea y alivio de base de datos.
- **Búsqueda Avanzada:** Búsqueda combinada (ILIKE) por marca, modelo y año. Filtrado por estado y ordenamiento de precios.
- **Panel de Administración (`/admin`):**
  - Autenticación protegida por JWT (cookies/local).
  - CRUD completo de vehículos.
  - Gestión interactiva de cotización del Dólar (ARS/USD), guardada dinámicamente en BD.
- **Gestión de Imágenes Moderna:**
  - Compresión y redimensionamiento automático en el lado del cliente (Navegador).
  - Subida al backend y reenvío directo a Cloudflare R2, devolviendo una URL pública rápida.
- **Seguridad robusta:** Ocultación de errores 500 (StackTrace enmascarado), delay anti-bruteforce en el login, y cabeceras de seguridad estrictas.

## Estructura de Directorios

```text
api/                 Backend: Vercel Serverless Functions
  autos.js           GET, POST de vehículos
  autos/[id].js      GET, PUT, DELETE de un vehículo individual
  config.js          Lectura/Escritura de configuraciones (ej: Dólar)
  login.js           Generación de token JWT
  upload.js          Subida de archivos a Cloudflare R2 vía S3 API
doc/                 Documentación de Arquitectura (Markdown y XML)
src/
  assets/            Imágenes estáticas y logos
  components/        Componentes UI reutilizables
  contexts/          Contextos globales (ConfigContext para cotizaciones)
  hooks/             Lógica de conexión, fetching y paginación
  layouts/           Estructuras compartidas (MainLayout)
  lib/               Utilidades de precio y validación
  pages/             Vistas principales (Home, CarDetail, AdminPanel)
```

## Desarrollo Local

### 1. Instalación de dependencias
Asegurate de tener Node >= 20.0.0 debido al uso del AWS SDK v3.
```bash
npm install
```

### 2. Variables de Entorno (`.env.local`)
Las credenciales sensibles **ya no se exponen al frontend**. Crea un archivo `.env.local` en la raíz (este archivo no se commitea):

```env
# Conexión a Neon PostgreSQL
DATABASE_URL="postgresql://usuario:password@host/database?sslmode=require"

# Credenciales Cloudflare R2
R2_ACCESS_KEY_ID="tu_access_key"
R2_SECRET_ACCESS_KEY="tu_secret"
R2_ACCOUNT_ID="tu_account_id"
R2_BUCKET_NAME="nombre-del-bucket"
R2_PUBLIC_URL="https://pub-xxxxxx.r2.dev"

# Seguridad y Autenticación Admin
JWT_SECRET="un_secreto_largo_y_seguro"
ADMIN_USERNAME="admin"
ADMIN_PASSWORD="password_seguro"
```

### 3. Ejecución (Localhost)
Para emular tanto el Frontend como las Vercel Serverless Functions (`/api`), se recomienda usar el CLI de Vercel:

```bash
# Instalar vercel CLI globalmente si no lo tienes
npm i -g vercel

# Levantar entorno de desarrollo integrado
vercel dev
```
La aplicación quedará disponible en `http://localhost:3000`.

*(Alternativamente, `npm run dev` levantará el frontend en el puerto 5173, pero las funciones `/api` no estarán montadas).*

## Base de Datos (Neon DB)

El sistema asume la existencia de las siguientes dos tablas en PostgreSQL:

**1. Tabla `autos`:**
```sql
CREATE TABLE autos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    marca TEXT NOT NULL,
    modelo TEXT NOT NULL,
    anio INTEGER NOT NULL,
    kilometros INTEGER NOT NULL,
    precio NUMERIC,
    precio_ars NUMERIC,
    descripcion TEXT,
    estado TEXT,
    fotos JSONB DEFAULT '[]'::jsonb
);
```

**2. Tabla `configuracion`:**
```sql
CREATE TABLE configuracion (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL,
    actualizado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
-- Inserta la cotización inicial
INSERT INTO configuracion (clave, valor) VALUES ('usd_to_ars_rate', '1450');
```

## Deploy en Producción

El proyecto está configurado nativamente para **Vercel**.
Al desplegar el proyecto, asegúrate de configurar las mismas variables de entorno (definidas en el paso 2) desde el Dashboard de Vercel. 

El archivo `vercel.json` se encarga de aplicar los HTTP Security Headers, rutear correctamente el modo SPA del frontend (hacia `index.html`) y respetar los endpoints dentro de la carpeta `/api/`.
