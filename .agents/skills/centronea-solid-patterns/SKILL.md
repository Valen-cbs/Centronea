---
name: centronea-solid-patterns
description: Usar al diseñar, modificar, revisar o depurar código de Centronea. Aplica SOLID, GRASP y patrones de diseño a responsabilidades, contratos, dependencias y extensiones.
---

# SOLID y patrones de diseño en Centronea

## Aplicar los cinco principios

- **Responsabilidad única (SRP).** Separá las decisiones de negocio del transporte HTTP, la presentación y la persistencia. Mantené juntas las reglas que cambian por el mismo motivo. Cuando el manejo de un error aparece en varias capas, corregí la regla en la capa responsable.
- **Abierto/cerrado (OCP).** Al incorporar otra variante de un comportamiento que ya cambia con frecuencia, reutilizá el punto de extensión existente o definilo en el límite que varía. Evitá repartir la misma decisión en condicionales de varios consumidores. Una estrategia encaja cuando varias implementaciones comparten un contrato y el comportamiento se elige por contexto o configuración.
- **Sustitución de Liskov (LSP).** Mantené las precondiciones, las garantías y la semántica de errores del contrato al sustituir una implementación. Revisá casos vacíos, errores y cancelación cuando correspondan. Verificá las mismas expectativas con las implementaciones que se usan de forma intercambiable.
- **Segregación de interfaces (ISP).** Exponé a cada consumidor las operaciones que necesita. Cuando varios consumidores usan el mismo contrato semántico, compartí su definición en la capa que lo posee y reutilizá sus tipos. Separá capacidades con necesidades distintas, como lectura y escritura. Una forma de datos similar, por sí sola, no justifica compartir contrato.
- **Inversión de dependencias (DIP).** Hacé que la lógica de negocio dependa de contratos enfocados en sus necesidades. Los adaptadores de infraestructura implementan esos contratos y se conectan en el punto de composición. Reutilizá la inyección existente y preferí parámetros o funciones tipadas cuando alcanzan. Evitá que una regla de negocio construya clientes de proveedores, elija servicios por valores fijos o importe implementaciones concretas innecesariamente.

## Elegir patrones según el problema

- Partí de las capas y contratos que ya usa Centronea. Un repositorio encapsula persistencia, un adaptador traduce el contrato de un proveedor y una estrategia encapsula una variante intercambiable. Introducí un patrón cuando el problema actual justifique esa separación y la extensión o la prueba resulte más simple.
- Usá GRASP para asignar la responsabilidad al módulo que posee la información necesaria y mantener alta cohesión y bajo acoplamiento. Evitá duplicar decisiones o crear interfaces que sólo reexpresen una implementación sin aportar un límite útil.
- Aplicá también [Configuración sin hardcodeo](../centronea-no-hardcoding/SKILL.md) para resolver valores que cambian entre entornos o por decisión del negocio.

## Revisar un cambio o un parche

Rastreá el fallo hasta el contrato o la capa que lo origina. Revisá quién controla la configuración, de qué dependen los consumidores y cuántos lugares habría que tocar para agregar una variante. Usá las pruebas existentes para verificar el comportamiento observable y agregá una prueba de regresión cuando falte cobertura del caso. Mantené la corrección dentro del alcance pedido.
