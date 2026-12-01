---
name: centronea-no-hardcoding
description: Usar al escribir o revisar código de Centronea para evitar valores de entorno o de negocio hardcodeados, especialmente dominios, aliases de fotos, URLs de servicios y buckets.
---

# Configuración sin hardcodeo en Centronea

- Identificá la fuente vigente antes de agregar un valor configurable. Reutilizá las variables de entorno, la configuración del negocio, los datos persistidos o los resolvers existentes según corresponda.
- Evitá introducir valores de despliegue o negocio en el código y en sus fallbacks. Si falta un dato necesario, usá el manejo de configuración faltante del proyecto.
- Para mostrar o descargar fotos en el navegador, usá `vehiclePhotoUrls.thumbnail` para vistas previas y `vehiclePhotoUrls.original` para el tamaño completo. El dominio vigente se configura con `R2_PUBLIC_URL` y los aliases históricos con `R2_LEGACY_PUBLIC_URLS`. Conservá la referencia guardada cuando forme parte del historial o del contrato de escritura.
- Usá valores ficticios en las pruebas. Al probar compatibilidad con datos históricos, inyectá una configuración que incluya un origen anterior y uno vigente.
- Revisá el diff antes de cerrar el cambio y comprobá que cada valor configurable nuevo se lea de su fuente. Las constantes que forman parte de un protocolo o algoritmo pueden expresarse en el código.
