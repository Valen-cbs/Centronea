# Reglas Permanentes del Proyecto Centronea

## 1. Regla Estricta: Prohibido Placeholders con Ejemplos en Vehículos
- **NUNCA** agregar `placeholder` con ejemplos (como `"Ej: Toyota"`, `"Ej: Corolla"`, `"Ej: 2022"`, `"Ej: 21000"`, `"0 si es nuevo"`, etc.) en formularios de vehículos (`CarFieldsGrid`, `AutoForm`, `AdminAICreator`, ni ningún formulario de autos o solicitud).
- El usuario ha ordenado explícitamente: *los campos no deben tener ejemplos aclaratorios por defecto*.
- Mantener los inputs limpios sin textos de ejemplo en el placeholder.

## 2. Regla Estricta: Control de Alcance (Scope)
- **NUNCA** modificar componentes, estilos o utilidades que el usuario NO haya solicitado explícitamente tocar.
- **NUNCA** tocar el Footer (`src/components/Footer.jsx`) ni alterar el iframe del mapa de Google Maps (`EMBED_MAP_URL`), coordenadas o estilos visuales a menos que se pida expresamente.
- Ante cualquier refactorización o mejora, limitarse exclusivamente a los archivos y objetivos solicitados.
