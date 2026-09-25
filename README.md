# Centronea

Catálogo automotor con administración, fotos en Cloudflare R2 y CentroAI (chat y voz). React 19 y Vite sirven el frontend; funciones Node en Vercel acceden a Neon PostgreSQL y a los proveedores externos.

## Desarrollo y verificación

Usar Node 22 y `npm ci`. Copiar `.env.example` a `.env` y completar las credenciales del entorno correspondiente.

```sh
npm run dev
npm test
npm run build
```

Vite incluye un adaptador local de `/api/*` y `/sitemap.xml`. Las pruebas usan dependencias simuladas y no requieren secretos ni escriben en producción. GitHub Actions ejecuta pruebas y build en pushes a `main` y pull requests.

## Contratos y arquitectura

- [Arquitectura y contratos actuales](docs/arquitectura.md)
- [Esquema verificado de Neon](docs/esquema-verificado.sql)
- [Frescura y rendimiento](docs/rendimiento_y_cache.md)
- [Cambios, evidencia y límites de verificación](docs/refactorizacion-2026-09-18.md)

La documentación histórica se conserva como referencia. Las afirmaciones anteriores de latencia, porcentajes de aciertos de caché y cumplimiento de estándares no representan mediciones ni certificaciones.

## Configuración

`DATABASE_URL` es exclusivamente de servidor. No usar prefijos `VITE_` para credenciales. Se necesitan las variables de administración y R2 descritas en `.env.example`; los proveedores de IA habilitados dependen de las claves configuradas.

La cotización proviene de `configuracion.usd_to_ars_rate`. Si falta o es inválida, las operaciones que necesitan conversión responden 503; no se inventa una tasa. Los filtros de precio sin `currency` se interpretan como USD. ARS debe indicarse explícitamente.

El control de abuso y tasa de peticiones (rate limiting) se gestiona de forma defensiva en memoria por instancia (`api/_lib/rateLimiter.js`), con ventanas deslizantes de 60 segundos y capacidad de hasta 10.000 IPs (`chat`: 10 req/min, `login`: 5 req/min, `transcribe`: 15 req/min, `parseCar`: 15 req/min). El tráfico de lectura pública está protegido en la CDN perimetral de Vercel (Edge en `gru1`) mediante cabeceras RFC 9111 SWR, absorbiendo picos de visitas en ~20 ms sin sobrecargar Neon PostgreSQL.

## Alcance de cambios

La refactorización preserva el diseño visual, Footer y mapa. Los formularios de vehículos no incorporan placeholders con ejemplos. Los cambios de código no ejecutan migraciones, no alteran datos de producción y requieren desplegarse para afectar el sitio publicado.
