# Centronea

Catalogo web de autos hecho con React y Vite. Incluye una vista publica para navegar vehiculos, una pagina de detalle y un panel privado simple para crear, editar y eliminar publicaciones.

## Stack

- React 19
- Vite 6
- React Router
- Tailwind CSS
- Neon Postgres Serverless con `@neondatabase/serverless`
- `@dnd-kit/*` para ordenar imagenes en el panel admin
- Vercel para hosting estatico y rewrites de SPA

## Funcionalidades

- Catalogo de vehiculos conectado a una tabla Postgres `autos`
- Busqueda por marca/modelo, filtro por estado y ordenamiento
- Paginacion con `LIMIT` y `OFFSET`
- Detalle de vehiculo con galeria, precios en USD/ARS y contacto por WhatsApp
- CRUD de vehiculos desde `/admin`
- Autenticacion admin temporal basada en `sessionStorage`
- Imagenes guardadas en Neon como valores `data:` dentro de la columna `fotos`

## Estructura

```text
src/
  assets/              Imagenes estaticas
  components/          Componentes reutilizables
  components/admin/    Componentes del panel admin
  hooks/               Hooks de datos y estado
  layouts/             Layouts compartidos
  lib/                 Cliente Neon, auth, imagenes y utilidades
  pages/               Paginas por ruta
```

Archivos importantes:

- `src/App.jsx`: rutas de la aplicacion
- `src/hooks/useAutos.js`: listado, filtros, paginacion y CRUD de autos
- `src/hooks/useAutoDetail.js`: consulta de detalle por `id`
- `src/lib/neonClient.js`: cliente de Neon
- `src/lib/storage.js`: helpers para comprimir imagenes y guardarlas en Neon
- `src/lib/adminAuth.js`: autenticacion admin temporal
- `vercel.json`: rewrite para soportar rutas SPA en produccion

## Desarrollo local

### 1. Instalar dependencias

```bash
npm install
```

### 2. Configurar variables de entorno

Crea un archivo `.env` con:

```env
VITE_NEON_DATABASE_URL=postgresql://usuario:password@host/database?sslmode=require
```

### 3. Levantar Vite

```bash
npm run dev
```

La app queda disponible en:

```text
http://127.0.0.1:5173/
```

### 4. Build de produccion

```bash
npm run build
```

### 5. Preview del build

```bash
npm run preview
```

## Base de datos

La app espera una tabla `autos` con columnas compatibles con:

- `id`
- `marca`
- `modelo`
- `anio`
- `kilometros`
- `precio`
- `precio_ars`
- `descripcion`
- `estado`
- `fotos`

`fotos` debe contener un array de imagenes como URLs o `data:` URLs. Las fotos nuevas se comprimen en el navegador y se guardan en Neon dentro de ese array. El frontend normaliza tanto arrays como strings JSON para mantener compatibilidad con datos migrados.

## Rutas

- `/`: catalogo publico
- `/auto/:id`: detalle de vehiculo
- `/login`: login admin
- `/admin`: panel privado

## Notas Importantes

- La conexion actual a Neon se hace desde el frontend mediante `VITE_NEON_DATABASE_URL`. Esto mantiene la app simple y funcional, pero no es ideal para credenciales de produccion publica.
- Las imagenes nuevas se guardan en Neon dentro de `autos.fotos`; no requieren storage externo.
- La autenticacion admin actual es solo client-side y usa credenciales hardcodeadas en `src/lib/adminAuth.js`; sirve para prototipo o uso interno, no como seguridad final.
- `vercel.json` reescribe todas las rutas a `index.html` para que React Router funcione en produccion.

## Deploy

Antes de desplegar en Vercel, configura:

```env
VITE_NEON_DATABASE_URL=postgresql://usuario:password@host/database?sslmode=require
```

Luego ejecuta:

```bash
npm run build
```
