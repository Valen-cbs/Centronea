# Reglas Permanentes del Proyecto Centronea

## 1. Regla Estricta: Prohibido Placeholders con Ejemplos en Vehículos
- **NUNCA** agregar `placeholder` con ejemplos (como `"Ej: Toyota"`, `"Ej: Corolla"`, `"Ej: 2022"`, `"Ej: 21000"`, `"0 si es nuevo"`, etc.) en formularios de vehículos (`CarFieldsGrid`, `AutoForm`, `AdminAICreator`, ni ningún formulario de autos o solicitud).
- El usuario ha ordenado explícitamente: *los campos no deben tener ejemplos aclaratorios por defecto*.
- Mantener los inputs limpios sin textos de ejemplo en el placeholder.

## 2. Regla Estricta: Control de Alcance (Scope)
- **NUNCA** modificar componentes, estilos o utilidades que el usuario NO haya solicitado explícitamente tocar.
- **NUNCA** tocar el Footer (`src/components/Footer.jsx`) ni alterar el iframe del mapa de Google Maps (`EMBED_MAP_URL`), coordenadas o estilos visuales a menos que se pida expresamente.
- Ante cualquier refactorización o mejora, limitarse exclusivamente a los archivos y objetivos solicitados.

## 3. Regla Estricta: Prohibido Auto-Scroll Involuntario de Página
- **NUNCA** utilizar `element.scrollIntoView()` en elementos o miniaturas internas que provoquen desplazamientos verticales de la ventana o del viewport general del usuario (`window.scrollY`) sin que haya sido una acción explícita de navegación hacia esa sección.
- Cualquier carrusel o tira de fotos deslizable DEBE mover única y exclusivamente su propio contenedor interno mediante `container.scrollTo({ left: ..., behavior: 'smooth' })`, manteniendo 100% inmóvil la pantalla vertical.
- **NUNCA** agregar efectos secundarios de scroll ni alterar el layout a menos que sea explícitamente pedido.

## 4. Guía Maestra de Arquitectura y Skills Centralizadas
- Todo el conocimiento operativo, técnico, límites de infraestructura (Vercel/Neon/R2), directivas comerciales de CentroAI y prevención de sobreingeniería se encuentra centralizado en un único documento maestro de skill: [`.agents/skills/strict-scope-no-autoscroll/SKILL.md`](.agents/skills/strict-scope-no-autoscroll/SKILL.md).

