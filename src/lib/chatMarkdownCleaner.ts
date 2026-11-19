/**
 * Limpiador y transformador defensivo de Markdown para CentroAI.
 * Diseñado bajo SRP/GRASP: Transforma estructuras de tablas Markdown (con | y ---)
 * en viñetas limpias y fluidas para que se lean de forma óptima en pantallas móviles (320px - 400px).
 */

/**
 * Convierte bloques de tablas Markdown a viñetas adaptativas mobile.
 * Ejemplo:
 * | Característica | Detalle |
 * | --- | --- |
 * | Motor | 1.8 Nafta |
 *
 * Se transforma en:
 * • **Motor**: 1.8 Nafta
 *
 * @param {string} content
 * @returns {string}
 */
export function cleanChatMarkdown(content: unknown) {
  if (!content || typeof content !== 'string') return '';

  const lines = content.split('\n');
  const resultLines: string[] = [];
  let tableRows: string[] = [];

  const flushTable = () => {
    if (tableRows.length === 0) return;

    // Filtrar filas separadoras tipo | --- | --- |
    const validRows = tableRows.filter((row) => {
      const trimmed = row.trim();
      return !/^\|?[\s:-]+(?:\|[\s:-]+)+\|?$/.test(trimmed);
    });

    if (validRows.length === 0) {
      tableRows = [];
      return;
    }

    // Parsear celdas de cada fila
    const parsedRows = validRows.map((row) => {
      const raw = row.trim();
      // Quitar pipes de borde si existen
      const inner = raw.replace(/^\|/, '').replace(/\|$/, '');
      return inner.split('|').map((c) => c.trim()).filter((c) => c.length > 0);
    }).filter((cells) => cells.length > 0);

    if (parsedRows.length === 0) {
      tableRows = [];
      return;
    }

    // Si la primera fila es un encabezado genérico ("Característica", "Detalle", "Item", "Especificación", etc.)
    let startIndex = 0;
    if (parsedRows.length > 1) {
      const firstRow = parsedRows[0];
      const isGenericHeader = firstRow.some((col) =>
        /^(caracter[ií]stica|especificaci[oó]n|propiedad|item|campo|clave|detalle|valor|descripci[oó]n)$/i.test(col)
      );
      if (isGenericHeader) {
        startIndex = 1;
      }
    }

    for (let i = startIndex; i < parsedRows.length; i++) {
      const cells = parsedRows[i];
      if (cells.length === 1) {
        resultLines.push(`• ${cells[0]}`);
      } else if (cells.length === 2) {
        resultLines.push(`• **${cells[0]}**: ${cells[1]}`);
      } else if (cells.length >= 3) {
        // Comparación de varios valores (ej: Modelo | Auto A | Auto B)
        const key = cells[0];
        const values = cells.slice(1).join(' vs ');
        resultLines.push(`• **${key}**: ${values}`);
      }
    }

    tableRows = [];
  };

  let inCodeBlock = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim().startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      flushTable();
      resultLines.push(line);
      continue;
    }

    if (inCodeBlock) {
      resultLines.push(line);
      continue;
    }

    const isTableRow = line.trim().startsWith('|') || (line.includes('|') && line.trim().endsWith('|'));

    if (isTableRow) {
      tableRows.push(line);
    } else {
      flushTable();
      resultLines.push(line);
    }
  }

  flushTable();

  return resultLines.join('\n');
}
