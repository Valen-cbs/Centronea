const normalize = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Alcance explícito de una edición; las menciones dentro de citas son contenido, no órdenes. */
export function requestedCarFields(text) {
  const instruction = normalize(text).replace(/"[^"]*"|“[^”]*”|'[^']*'/g, '');
  const fields = new Set();
  const patterns = {
    marca: /\bmarca\b/,
    modelo: /\b(?:modelo|version)\b/,
    color: /\bcolor\b/,
    combustible: /\b(?:combustible|nafta|diesel|gnc|hibrido|electrico)\b/,
    transmision: /\b(?:transmision|caja)\b/,
    ubicacion: /\b(?:ubicacion|localidad|ciudad)\b/,
    tipo_vehiculo: /\b(?:tipo de vehiculo|categoria)\b/,
    anio: /\b(?:ano|anio)\b/,
    kilometros: /\b(?:kilometraje|kilometros|km)\b/,
    estado: /\b(?:estado|0\s?km|cero km|a estrenar)\b/,
    descripcion: /\b(?:descripcion|texto|redaccion|detalle|detalles)\b|\b(?:mejorala|mejoramela|reescribila|reescribimela|rehacela|enriquecela)\b/,
  };
  for (const [field, pattern] of Object.entries(patterns)) {
    if (pattern.test(instruction)) fields.add(field);
  }
  if (/\b(?:precio|valor|pesos|ars|dolares|usd|cotizacion)\b|\$\s*\d/.test(instruction)) {
    fields.add('precio');
    fields.add('precio_ars');
  }
  // El único cambio derivado permitido es kilometraje cero al pedir expresamente 0km.
  if (/\b(?:0\s?km|cero km|a estrenar)\b/.test(instruction)) fields.add('kilometros');
  if (fields.has('descripcion')) {
    // "Descripción del modelo en buen estado" aporta contexto; no autoriza
    // cambiar modelo ni estado. Los campos adicionales necesitan su propia orden.
    for (const field of [...fields].filter(field => field !== 'descripcion')) {
      const target = field === 'precio' || field === 'precio_ars'
        ? /\b(?:precio|valor|pesos|ars|dolares|usd)\b/ : patterns[field];
      const directOrder = new RegExp(`(?:cambi\\w*|modific\\w*|correg\\w*|actualiz\\w*|pone\\w*|subi\\w*|baja\\w*)\\s+(?:(?:el|la|los|las|su)\\s+)?${target.source}`);
      const separateClause = instruction.split(/[,;]|\by\b/).some(clause =>
        !patterns.descripcion.test(clause) && target.test(clause)
        && /(?:cambi|modific|correg|actualiz|pone|subi|baja)|\b(?:a|es|son)\b|\d/.test(clause));
      if (!directOrder.test(instruction) && !separateClause) fields.delete(field);
    }
  }
  return fields;
}
