import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Manifest } from 'vite';

export function checkInitialBundle(root = process.cwd()) {
  // Revisar el grafo real de producción: los nombres de chunks cambian entre builds.
  const manifest = JSON.parse(readFileSync(resolve(root, 'dist/.vite/manifest.json'), 'utf8')) as Manifest;
  const visited = new Set<string>();
  function visit(key: string) {
    if (visited.has(key)) return;
    if (!manifest[key]) throw new Error(`Chunk faltante: ${key}`);
    visited.add(key);
    for (const dependency of manifest[key].imports || []) visit(dependency);
  }

  visit('index.html');
  for (const name of ['Home', 'ChatAgent']) {
    const entry = Object.entries(manifest).find(([, chunk]) => chunk.name === name);
    if (!entry) throw new Error(`Entrada faltante: ${name}`);
    visit(entry[0]);
  }

  const forbidden = /^(vendor-zod|vendor-dnd|vendor-motion|CarLightbox|ChatWindow|CentroAILiveModal)$/;
  // Incluye el router con bloqueo de borradores. Unidades: KiB binarios, gzip por archivo.
  const maxGzipBytes = 150 * 1024;
  let bytes = 0;
  let gzipBytes = 0;
  for (const key of visited) {
    const chunk = manifest[key];
    if (chunk.name && forbidden.test(chunk.name)) {
      throw new Error(`${chunk.name} volvió a la carga inicial de la portada`);
    }
    if (!chunk.file.endsWith('.js')) continue;
    const contents = readFileSync(resolve(root, `dist/${chunk.file}`));
    bytes += contents.length;
    gzipBytes += gzipSync(contents).length;
  }

  if (gzipBytes > maxGzipBytes) {
    throw new Error(`Bundle inicial fuera de presupuesto: ${gzipBytes} bytes gzip; máximo ${maxGzipBytes} (150 KiB).`);
  }

  return {
    scope: 'Portada y botón de chat, antes de cargar carrusel interactivo o abrir galería',
    javascriptBytes: bytes,
    gzipBytes,
    maxGzipBytes,
    note: 'Tamaño estático; no representa LCP ni tiempo de carga real.',
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(checkInitialBundle(), null, 2));
}
