const SPANISH_STOP_WORDS = new Set([
  'de', 'del', 'la', 'las', 'el', 'los', 'en', 'con', 'y', 'o', 'un', 'una', 'unos', 'unas',
  'por', 'para', 'caja', 'auto', 'autos', 'vehiculo', 'vehiculos',
]);

export function normalizeCatalogText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function parseSearchTokens(rawQuery?: string | null) {
  const clean = normalizeCatalogText(rawQuery || '')
    .replace(/(\d+),(\d+)/g, '$1.$2')
    .replace(/[^\w\s.]/g, ' ')
    .replace(/(?<!\d)\.|\.(?!\d)/g, ' ');

  const rawTokens = clean.split(/\s+/).filter(Boolean);
  const filtered = rawTokens.filter((t) => !SPANISH_STOP_WORDS.has(t));
  return filtered.length > 0 ? filtered : rawTokens;
}

export function extractSearchCriteria(rawQuery?: string | null) {
  const tokens = parseSearchTokens(rawQuery);
  let isAuto = false;
  let isManual = false;
  const textTokens: string[] = [];

  for (const t of tokens) {
    if (['automatica', 'automatico', 'automaticas', 'automaticos', 'automat'].includes(t)) {
      isAuto = true;
    } else if (['manual', 'mecanica', 'mecanico'].includes(t)) {
      isManual = true;
    } else {
      textTokens.push(t);
    }
  }

  return {
    tokens,
    textTokens,
    isAuto,
    isManual,
  };
}

