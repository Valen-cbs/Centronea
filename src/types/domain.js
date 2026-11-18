/**
 * @file domain.js - Contratos de Dominio y Definiciones de Tipos (GRASP: Protected Variations).
 * 
 * Centraliza la documentación y especificación formal de las entidades del sistema
 * para desacoplar el frontend de cambios en la base de datos o APIs externas.
 */

/**
 * @typedef {'Nuevo' | 'Usado'} CarState
 */

/**
 * Entidad normalizada de un vehículo para el catálogo y tarjetas públicas.
 * @typedef {Object} AutoCatalogItem
 * @property {string|number} id - Identificador único del vehículo.
 * @property {string} marca - Marca del vehículo (e.g., 'Toyota', 'Volkswagen').
 * @property {string} modelo - Modelo y versión (e.g., 'Hilux SRV 4x4').
 * @property {string} [color] - Color exterior de la carrocería.
 * @property {string} [combustible] - Tipo de combustible (e.g., 'Nafta', 'Diésel').
 * @property {string} [transmision] - Tipo de transmisión o caja (e.g., 'Manual', 'Automática').
 * @property {string} [ubicacion] - Ubicación física del vehículo.
 * @property {number|null} anio - Año de fabricación.
 * @property {number|null} kilometros - Kilometraje recorrido.
 * @property {number|null} precio - Precio en Dólares Estadounidenses (USD).
 * @property {number|null} precio_ars - Precio en Pesos Argentinos (ARS).
 * @property {string} descripcion - Descripción detallada o equipamiento.
 * @property {CarState} estado - Estado de disponibilidad o condición comercial.
 * @property {'auto'|'moto'|'camioneta'|'utilitario'} tipo_vehiculo - Categoría interna usada para filtrar.
 * @property {string[]} fotos - Listado de URLs de fotos públicas.
 * @property {number} fotos_total - Cantidad total de fotos asociadas al vehículo.
 * @property {boolean} hasMultiplePhotos - Indica si cuenta con más de una fotografía.
 * @property {string|undefined} primaryPhoto - URL de la foto principal de portada.
 * @property {string} [revision] - Revisión del vehículo que acompaña sus fotos y atributos.
 * @property {string} [version] - Revisión global del catálogo al leer el detalle.
 * @property {string|null} [deleted_at] - Fecha y hora ISO en que el vehículo fue enviado a la papelera.
 * @property {string|null} [sold_at] - Fecha y hora ISO en que el vehículo fue marcado como vendido.
 */

/**
 * Mensaje intercambiado en la conversación con el agente de inteligencia artificial CentroAI.
 * @typedef {Object} ChatMessage
 * @property {string} id - Identificador único del mensaje o hash temporal.
 * @property {'user' | 'assistant' | 'system'} role - Emisor del mensaje.
 * @property {string} content - Texto o markdown del mensaje.
 */

export {};
