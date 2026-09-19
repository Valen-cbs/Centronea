import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

// Revisar el grafo real de producción: los nombres de chunks cambian entre builds.
const manifest = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'));
const visited = new Set();
function visit(key) {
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

const forbidden = /^(vendor-swiper|vendor-zod|vendor-dnd|CarLightbox|ChatWindow|CentroAILiveModal)$/;
let bytes = 0;
let gzipBytes = 0;
for (const key of visited) {
  const chunk = manifest[key];
  if (forbidden.test(chunk.name)) {
    throw new Error(`${chunk.name} volvió a la carga inicial de la portada`);
  }
  if (!chunk.file.endsWith('.js')) continue;
  const contents = readFileSync(`dist/${chunk.file}`);
  bytes += contents.length;
  gzipBytes += gzipSync(contents).length;
}

console.log(JSON.stringify({
  scope: 'Portada y botón de chat, antes de cargar carrusel interactivo o abrir galería',
  javascriptBytes: bytes,
  gzipBytes,
  note: 'Tamaño estático; no representa LCP ni tiempo de carga real.',
}, null, 2));
