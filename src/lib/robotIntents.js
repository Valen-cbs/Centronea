/**
 * robotIntents.js - Análisis semántico de intención de consultas para la mascota CentroAI.
 * Principio SRP: Separa el procesamiento de intenciones de la capa de renderizado visual.
 */

const FINANCING_KEYWORDS = [
  'cuota', 'financi', 'anticipo', 'credito', 'crédito', 'banco',
  'tasa', 'prendario', 'meses'
];
const FINANCING_REGEX = /\binter[eé]s(?:es)?\b/i;

const TRADE_IN_KEYWORDS = [
  'permuta', 'permut', 'tomar', 'toman', 'parte de pago',
  'llave por llave', 'llave contra llave', 'entregar mi', 'mi usado'
];

const WARRANTY_KEYWORDS = [
  'garant', 'mecanic', 'mecánic', 'motor', 'caja', 'revis',
  'peritaje', 'papel', 'transferencia', 'deuda', 'patente'
];

const LOCATION_KEYWORDS = [
  'donde', 'dónde', 'ubicac', 'direccion', 'dirección', 'horario',
  'abren', 'abierto', 'visita', 'probar', 'agencia'
];

const STOCK_KEYWORDS = [
  'stock', 'auto', 'coche', 'camioneta', 'vehiculo', 'vehículo',
  'disponib', 'catalogo', 'catálogo', 'tenes', 'tienen', 'precio',
  'cuanto vale', 'cuánto'
];

const CAR_KEYWORDS = [
  'focus', 'fiesta', 'gol', 'cruze', 'cronos', 'hilux', 'ranger', '208', '2008', '308', 'amarok',
  'corolla', 'civic', 'etios', 'sandero', 'duster', 'ecosport', 'eco sport', 'suran', 'kangoo',
  'partner', 'berlingo', 'kwid', 't-cross', 'tcross', 'tracker', 'yaris', 'polo', 'virtus', 'toro',
  's10', 'saveiro', 'strada', 'compass', 'renegade', 'kicks', 'onix', 'prisma', 'spin', 'captur',
  'stepway', 'logan', 'palio', 'siena', 'argo', 'mobi', 'ka', 'sw4', 'peugeot', 'ford', 'chevrolet',
  'volkswagen', 'vw', 'toyota', 'fiat', 'renault', 'honda', 'nissan', 'jeep'
];

/**
 * Analiza la última pregunta del usuario y retorna un texto dinámico y específico para el robot.
 * @param {string} query - Consulta del usuario.
 * @returns {string} Texto de pensamiento dinámico.
 */
export function getThinkingText(query = '') {
  if (!query || typeof query !== 'string') return 'Pensando respuesta...';
  const q = query.toLowerCase().trim();

  if (FINANCING_KEYWORDS.some(kw => q.includes(kw)) || FINANCING_REGEX.test(q)) {
    return 'Calculando financiación...';
  }

  if (TRADE_IN_KEYWORDS.some(kw => q.includes(kw))) {
    return 'Analizando permuta...';
  }

  if (WARRANTY_KEYWORDS.some(kw => q.includes(kw))) {
    return 'Verificando garantía y estado...';
  }

  if (LOCATION_KEYWORDS.some(kw => q.includes(kw))) {
    return 'Consultando horarios y visita...';
  }

  const matchedCar = CAR_KEYWORDS.find(c => q.includes(c));
  if (matchedCar) {
    const formatted = matchedCar.length <= 3 ? matchedCar.toUpperCase() : matchedCar.charAt(0).toUpperCase() + matchedCar.slice(1);
    return `Buscando datos de ${formatted}...`;
  }

  if (STOCK_KEYWORDS.some(kw => q.includes(kw))) {
    return 'Revisando stock disponible...';
  }

  return 'Pensando respuesta...';
}
