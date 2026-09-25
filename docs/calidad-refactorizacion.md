> **Nota de referencia histórica (Septiembre 2026):** Este documento registra mediciones y verificaciones intermedias previas (104 pruebas en 18 archivos). Para la suite actual (559 pruebas en 80 archivos) y arquitectura vigente, consultar [arquitectura.md](arquitectura.md).

# Revisión de calidad y refactorización

## Alcance y criterio

Revisión del flujo catálogo → hooks → cliente HTTP, formularios manual/asistido,
servicios de vehículos, endpoints y transporte de chat/voz. Se conservaron las
optimizaciones de carga inicial que ya estaban en el directorio de trabajo.

El objetivo fue redistribuir responsabilidades con contratos equivalentes. No se
cambiaron rutas, esquema de base de datos, autenticación, reglas de precios,
textos de interfaz ni estilos. Footer y mapa permanecen intactos.

## Hallazgos y cambios

| Hallazgo | Refactorización | Principios aplicados |
| --- | --- | --- |
| `useAutosCatalog` reunía estado React, construcción de solicitudes y caché de fotos; una tarjeta y otro hook importaban el módulo para acceder a datos | `catalogService` posee las consultas y la caché. Los hooks conservan el estado y la protección contra respuestas fuera de orden. Se mantienen las exportaciones anteriores por compatibilidad | GRASP: alta cohesión, bajo acoplamiento, controlador. SOLID: responsabilidad única |
| Catálogo y administración calculaban los mismos metadatos de paginación | `catalogPagination` concentra ese cálculo, conservando una página para inventario vacío y el comportamiento fuera de rango | GRASP: experto en información. SOLID: responsabilidad única |
| Formularios manual y asistido duplicaban valores iniciales, kilometraje de vehículos nuevos y limpieza de errores relacionados | `carFormState` contiene funciones puras compartidas. Conserva valores cero, cadenas vacías y kilometrajes existentes | GRASP: experto en información, alta cohesión. SOLID: responsabilidad única |
| El componente de carga asistida conocía el endpoint, la conversión monetaria y el filtrado de campos devueltos | `requestCarDraft` devuelve una propuesta parcial y el mensaje. La vista conserva el control del estado actual y combina la propuesta al recibirla | GRASP: indirección, controlador. SOLID: separación de presentación y acceso a servicios |
| Chat y TTS repetían cancelación, listener de cierre y espera de `drain` | `createResponseStream` posee el ciclo de vida del transporte. Cada endpoint conserva su formato, duración, política de errores y auditoría | GRASP: creador, alta cohesión. SOLID: responsabilidad única e interfaz reducida |

Se emplearon módulos y funciones, sin jerarquías artificiales. La API de respuesta
se consume por su contrato (`write`, eventos y estado), y el acceso HTTP queda
encapsulado en servicios sustituibles en pruebas. No hay una jerarquía nueva a la
que corresponda aplicar sustitución de Liskov. No se afirma que todo el proyecto
cumpla automáticamente todos los principios SOLID por estas extracciones.

## Compatibilidad verificada

- Contrato de consultas públicas y administrativas; filtros de precio cero,
  moneda, estado, orden y paginación.
- Normalización de fotos, reutilización de caché poblada y errores sin cachear.
- Estado independiente de cada formulario; conservación del kilometraje y
  limpieza de errores sin borrar errores de otros campos.
- Conversión asistida: sólo completa un precio faltante con cotización numérica
  positiva; mantiene ambos precios cuando ya existen y conserva el redondeo.
- Respuestas de chat y TTS: cabeceras, orden de fragmentos, mensajes de interrupción,
  respuesta 503 previa al audio y liberación del iterador/listeners.
- Transporte: espera de `drain`, desconexión durante una escritura y cierre normal.

## Validación

- Base previa: 70 pruebas.
- Resultado: `npm test`, **104 pruebas aprobadas en 18 archivos**.
- `npm run check:performance`: build y control del grafo de dependencias aprobados.
- JavaScript gzip previo al carrusel: 158.457 bytes frente a 158.390 antes de esta
  refactorización (+67 bytes). Se preserva la separación de galería, Swiper, chat
  completo, voz en vivo y dependencias administrativas.
- `git diff --check`: sin errores de formato.

## Límites de la revisión

Las pruebas de endpoints sustituyen proveedores externos; no constituyen una
certificación de disponibilidad de IA, micrófono o infraestructura de producción.
No se realizaron escrituras en producción ni despliegues.

`useLiveSession` continúa siendo un controlador extenso de conversación, captura,
visualización y reproducción. Separar su máquina de estados requiere pruebas de
interrupciones y permisos en dispositivos reales. También conviene caracterizar
el ciclo de vida de URLs de previsualización: AutoForm revoca URLs al cambiar la
lista y AdminAICreator sólo revoca las retiradas individualmente. No se alteró ese
comportamiento como parte de estas extracciones de contratos equivalentes.
