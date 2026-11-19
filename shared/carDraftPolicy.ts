const normalize = (text: unknown) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const normalizePhrase = (text: unknown) => normalize(text)
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

function instructionMentions(instruction: string, value: string) {
  const phrase = normalizePhrase(value);
  return phrase && (` ${instruction} `).includes(` ${phrase} `);
}

function candidateValueMentioned(field: string, value: unknown, instruction: string) {
  if (typeof value !== 'string' || !value.trim()) return false;
  if (instructionMentions(instruction, value)) return true;

  const normalizedValue = normalizePhrase(value);
  const aliases: Record<string, Record<string, string[]> | undefined> = {
    color: {
      blanco: ['blanca'], blanca: ['blanco'], negro: ['negra'], negra: ['negro'],
      rojo: ['roja'], roja: ['rojo'], plateado: ['plateada'], plateada: ['plateado'],
      dorado: ['dorada'], dorada: ['dorado'], gris: ['grises'], marron: ['marron'],
    },
    transmision: {
      automatico: ['automatica', 'automatic'], automatica: ['automatico', 'automatic'],
      manual: ['manual'],
    },
  };

  return (aliases[field]?.[normalizedValue] || []).some(alias => instructionMentions(instruction, alias));
}

/** Alcance explícito de una edición; las menciones dentro de citas son contenido, no órdenes. */
export function requestedCarFields(text: unknown, proposedFields: Record<string, unknown> = {}) {
  const instruction = normalize(text).replace(/"[^"]*"|“[^”]*”|'[^']*'/g, '');
  const normalizedInstruction = normalizePhrase(instruction);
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
  type FieldWithPattern = keyof typeof patterns;
  type DraftField = FieldWithPattern | 'precio' | 'precio_ars';
  const fields = new Set<DraftField>();
  const inferredFields = new Set<DraftField>();
  for (const field of Object.keys(patterns) as FieldWithPattern[]) {
    if (patterns[field].test(instruction)) fields.add(field);
  }
  for (const field of ['marca', 'modelo', 'color', 'combustible', 'transmision', 'ubicacion', 'tipo_vehiculo'] as const) {
    if (candidateValueMentioned(field, proposedFields[field], normalizedInstruction)) {
      fields.add(field);
      inferredFields.add(field);
    }
  }
  const proposedYear = Number(proposedFields.anio);
  if (Number.isInteger(proposedYear) && proposedYear >= 1900 && proposedYear <= 2099
    && new RegExp(`\\b${proposedYear}\\b`).test(instruction)) {
    fields.add('anio');
    inferredFields.add('anio');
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
      if (inferredFields.has(field)) continue;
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
