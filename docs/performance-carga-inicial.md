# Carga inicial: revisión del 18 de septiembre de 2026

Comparación local contra el build del commit `9f7f373`, con las mismas dependencias.

| JavaScript de portada, antes de activar el carrusel | Antes | Después |
| --- | ---: | ---: |
| Minificado | 587.296 bytes | 486.932 bytes |
| Comprimido con gzip | 190.556 bytes | 158.390 bytes |

Reducción del 17,1 % minificado y 16,9 % gzip en esa fase. Incluye la entrada,
Home, el botón de chat y todas sus dependencias estáticas. Antes también incluía
HeroSection, montado inmediatamente pese a su importación dinámica.

## Cambios

- HeroSection se carga junto con Home: el buscador y el contenido de respaldo ya
  no esperan otro módulo. El espacio del buscador también existe desde el primer render.
- Swiper se importa cuando hay suficientes vehículos. Mientras se descarga,
  HeroSlide muestra la primera foto con prioridad alta, el mismo texto y dimensiones.
  Swiper y su CSS siguen descargándose para habilitar la interacción; el ahorro
  anterior corresponde a dependencias previas a la primera imagen, no al total de la visita.
- Las tarjetas importan CarLightbox al abrir una galería. Después del primer uso
  se conserva montada para mantener la animación de cierre y las reaperturas.
- La consulta de veinte autos del carrusel espera la primera revalidación de
  configuración. Ya no se vuelve a disparar por recibir un objeto de configuración
  nuevo; sí se actualiza al cambiar la cotización. El catálogo principal sigue
  consultándose en paralelo y sirve de respaldo para la portada.

## Verificación

- `npm test`: 70 pruebas aprobadas.
- `npm run check:performance`: build y comprobación del grafo del bundle.
  Rechaza Swiper, galería, chat completo, voz en vivo, Zod y drag and drop entre
  las dependencias estáticas de la portada. El botón del chat permanece disponible.
- Navegador local con datos reales: catálogo y carrusel visibles, galería abierta
  correctamente con fotos y controles.
- Footer, mapa y hoja de estilos sin cambios.

## Límites y puntos restantes

La comparación mide bytes, no una mejora porcentual de LCP ni de tiempo real.
Falta medir Core Web Vitals tras desplegar, con dispositivos y redes representativos.
Framer Motion sigue en la entrada por las animaciones del encabezado y catálogo.
Las imágenes remotas, las fuentes, Google Analytics/GTM y la latencia de la API
también pueden dominar el tiempo de carga. La API conserva la validación de la
cotización del servidor y las respuestas `no-store`, sin introducir precios obsoletos.
