# Auditoría y mejora visual de Centronea

Fecha: 13 de septiembre de 2026.
Referencia: https://centronea.com y aplicación local en http://localhost:5174.

## Diagnóstico previo

- **Está bien:** logo e identidad ámbar, fotografías reales, navegación corta, catálogo con búsqueda y filtros, galerías y consulta por vehículo. Se conservaron.
- **Mejoraría:** hero de 500 px en desktop, cuatro columnas estrechas, títulos largos, fotografía de altura fija, precio fragmentado en el detalle móvil y demasiadas miniaturas antes de la consulta.
- **Parece genérico / generado por IA:** halo y láser del header, inclinación y spotlight de las cards, cuadrícula decorativa, paneles anidados, radios grandes y copy institucional abstracto.
- **Inconsistencias:** radios entre 12 y 32 px, serif y sans sin una jerarquía clara, metadata en mayúsculas con tracking excesivo, skeleton con columnas distintas al catálogo.
- **Prioridad alta:** marco general sobrio; fotografía y datos de las cards; destacados y búsqueda compactos; detalle móvil; contacto simple.

## Cambios aplicados

| Archivo | Problema y solución |
| --- | --- |
| `src/layouts/MainLayout.jsx` | Se retira la cuadrícula y se delimita el estilo del sitio público. |
| `src/index.css` | Fondo plano, ancho máximo de 1440 px, radios de 8 px para superficies y controles, tipografía y espaciados coherentes. Reglas acotadas para no cambiar administración ni chat. |
| `src/components/Header.jsx` | Header sólido y compacto, sin halo ni láser; mismo logo, navegación y cambio de tema. |
| `src/components/HeroSection.jsx` | Destacados de 340 px en desktop, 300 en tablet y 250 en móvil; foto y título separados en desktop. Mismo carrusel y destinos. Buscador sin panel exterior. |
| `src/components/CatalogSection.jsx` | 4 columnas desde 1600 px, 3 desde 1024, 2 desde 640 y 1 en móvil. Se retira `contentVisibility` del contenedor de cada card para evitar zonas omitidas en capturas completas. |
| `src/components/LoadingGrid.jsx` | Misma grilla y proporción fotográfica que las cards. |
| `src/components/FiltersBar.jsx` | Encabezado y contador sin panel flotante; controles con tamaños y radios coherentes. |
| `src/components/CarCard.jsx` | Sin inclinación, spotlight ni sombra flotante. Marca, modelo, año, kilometraje y precio con jerarquía más clara. |
| `src/components/CarCardSlider.jsx` | Fotografía 4:3 sin altura fija ni zoom decorativo. Controles visibles al enfocar con teclado. |
| `src/pages/CarDetail.jsx` | Se eliminan paneles anidados y fondos decorativos. Precio legible y datos sin píldoras. |
| `src/components/CarDetailGallery.jsx` | Foto principal completa y miniaturas en 4 columnas móviles y 6 desde 640 px. Mismas acciones y fotos. |
| `src/components/CarDetailSkeleton.jsx` | Proporciones y columnas alineadas al detalle. |
| `src/components/Footer.jsx` | Contacto sin tarjeta envolvente; institucional a ancho completo en tablet; mapa sin inversión de color ni escala de grises. Datos y URLs conservados. |

Se mantienen la carga diferida de fotos, lógica de selección de destacados, solicitudes, filtros, ordenamiento, paginación, handlers y estados funcionales. No se agregaron dependencias al proyecto. Las herramientas de navegador se instalaron temporalmente en `/tmp/centronea-visual`.

## Validación

- Chromium: home y detalle sin overflow horizontal en 1920, 1440, 1366, 768, 390 y 375 px.
- Revisión visual de escritorio, tablet, móvil y temas claro/oscuro.
- Búsqueda por marca, modelo y año, estado sin resultados y limpieza de filtros.
- Filtros nuevos/usados, ordenamiento y avance/retroceso de página.
- Expandir/contraer descripción, siguiente foto, apertura/cierre de galería y navegación al detalle.
- Enlace de WhatsApp conservado; no se enviaron mensajes.
- Navegación desde detalle a contacto y catálogo; mapa cargado.
- Acceso a `/admin` sin sesión redirige a login. No se iniciaron sesiones ni se hicieron operaciones administrativas.
- Comparación de AST: props interactivas y de datos conservadas en los componentes modificados.
- `npm test`: 28 pruebas, 4 archivos, todas aprobadas.
- `npm run build`: aprobado.
- `git diff --check`: aprobado.

No se detectaron errores de API ni excepciones de JavaScript durante el recorrido funcional. No se probó dictado real, envío de consultas, compartir mediante aplicaciones externas ni operaciones autenticadas; su lógica no se modificó.

Las capturas antes/después y scripts temporales están en `/tmp/centronea-visual`. Capturas finales representativas: `final-desktop.png`, `final-catalog.png`, `final-dark-mobile.png`, `contact-390.png` y `detail-after-375.png`.

## Observaciones pendientes, sin cambiar datos comerciales

1. La dirección visible dice **Av. Alvear 599**, pero `EMBED_MAP_URL` consulta **537**. Confirmar el domicilio antes de cambiar el mapa.
2. El texto institucional conserva expresiones como “rigurosos estándares”, “transparencia absoluta” y “asesoramiento integral”. Propuesta para revisión:
   - Título: **Centronea Automotores en Resistencia**.
   - Texto: **Conocé nuestros vehículos y contactanos para consultar por la unidad que te interesa.**
3. El fallback del hero conserva “la mayor confianza y respaldo institucional”. Alternativa: **Explorá el catálogo de vehículos de Centronea.**
4. El widget CentroAI conserva su presentación y comportamiento original; sigue teniendo robots, brillo y globos animados que contrastan con el resto del sitio. No se modificaron sus componentes.
