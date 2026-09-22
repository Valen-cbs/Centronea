---
name: strict-scope-no-autoscroll
description: Regla estricta para evitar auto-scroll vertical involuntario de página y preservar el alcance mínimo solicitado.
---

# Regla de Alcance Estricto y Cero Auto-Scroll Involuntario

## 1. Prohibición de scrollIntoView en componentes secundarios
- **NUNCA** llamar a `element.scrollIntoView()` en miniaturas, botones, tabs o elementos hijos que no constituyan una navegación intencional de página completa.
- `scrollIntoView()` fuerza al navegador a desplazar ancestros y `window.scrollY`, saltando la página hacia abajo (por ejemplo, mostrando la descripción del vehículo) de manera no deseada.
- **Patrón Obligatorio:** En contenedores desplazables horizontalmente (`overflow-x-auto`), manipular única y exclusivamente el scroll del propio contenedor usando:
  ```javascript
  container.scrollTo({
    left: targetLeft,
    behavior: 'smooth',
  });
  ```
- Mantener siempre inmóvil `window.scrollY` durante la navegación entre fotos.

## 2. Control Estricto de Alcance
- Modificar exclusivamente los componentes solicitados por el usuario.
- No alterar layouts, arquitecturas ni estilos de componentes circundantes.
