import { neon } from '@neondatabase/serverless';
import fs from 'fs';
import sharp from 'sharp';

const SUPABASE_URL_PATTERN = /supabase/i;
const DATA_URL_PATTERN = /^data:image\//i;
const DEFAULT_CONCURRENCY = 4;
const MAX_IMAGE_SIZE = 1600;
const JPEG_QUALITY = 82;

function readDatabaseUrl() {
  const env = fs.readFileSync('.env', 'utf8');
  const match = env.match(/^VITE_NEON_DATABASE_URL=(.*)$/m);
  const databaseUrl = match?.[1]?.trim().replace(/^"|"$/g, '');

  if (!databaseUrl) {
    throw new Error('Falta VITE_NEON_DATABASE_URL en .env.');
  }

  return databaseUrl;
}

function parseArgs() {
  const args = new Set(process.argv.slice(2));

  return {
    dryRun: args.has('--dry-run'),
    force: args.has('--force'),
  };
}

function formatBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function writeBackup(rows) {
  const backupDirectory = 'backups';
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = `${backupDirectory}/supabase-fotos-before-neon-migration-${timestamp}.json`;
  const payload = rows.map(({ id, marca, modelo, fotos }) => ({ id, marca, modelo, fotos }));

  fs.mkdirSync(backupDirectory, { recursive: true });
  fs.writeFileSync(backupPath, JSON.stringify(payload, null, 2));

  return backupPath;
}

function isMigratableUrl(value) {
  return (
    typeof value === 'string' &&
    SUPABASE_URL_PATTERN.test(value) &&
    !DATA_URL_PATTERN.test(value)
  );
}

function getMimeType(response, url) {
  const contentType = response.headers.get('content-type')?.split(';')[0]?.trim();

  if (contentType?.startsWith('image/')) {
    return contentType;
  }

  const cleanUrl = url.split('?')[0].toLowerCase();

  if (cleanUrl.endsWith('.png')) return 'image/png';
  if (cleanUrl.endsWith('.webp')) return 'image/webp';
  if (cleanUrl.endsWith('.gif')) return 'image/gif';
  if (cleanUrl.endsWith('.avif')) return 'image/avif';

  return 'image/jpeg';
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await mapper(items[currentIndex], currentIndex);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => worker(),
  );

  await Promise.all(workers);

  return results;
}

async function compressImage(bytes) {
  try {
    return await sharp(bytes)
      .rotate()
      .resize({
        width: MAX_IMAGE_SIZE,
        height: MAX_IMAGE_SIZE,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({
        quality: JPEG_QUALITY,
        mozjpeg: true,
      })
      .toBuffer();
  } catch {
    return bytes;
  }
}

async function downloadAsDataUrl(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }

  const bytes = Buffer.from(await response.arrayBuffer());
  const compressedBytes = await compressImage(bytes);
  const wasCompressed = compressedBytes !== bytes;
  const mimeType = wasCompressed ? 'image/jpeg' : getMimeType(response, url);
  const dataUrl = `data:${mimeType};base64,${compressedBytes.toString('base64')}`;

  return {
    dataUrl,
    bytes: bytes.length,
    compressedBytes: compressedBytes.length,
    mimeType,
  };
}

async function main() {
  const { dryRun, force } = parseArgs();
  const sql = neon(readDatabaseUrl(), { disableWarningInBrowsers: true });
  const rows = await sql`
    SELECT id, marca, modelo, fotos
    FROM autos
    WHERE EXISTS (
      SELECT 1
      FROM unnest(fotos) AS foto
      WHERE foto ILIKE '%supabase%'
    )
    ORDER BY marca, modelo
  `;

  const plannedRows = rows
    .map((row) => ({
      ...row,
      photosToMigrate: (row.fotos ?? []).filter(isMigratableUrl).length,
    }))
    .filter((row) => row.photosToMigrate > 0);

  const totalPhotos = plannedRows.reduce((sum, row) => sum + row.photosToMigrate, 0);

  console.log(
    `${dryRun ? 'Dry-run' : 'Migracion'}: ${plannedRows.length} autos, ${totalPhotos} fotos de Supabase.`,
  );

  if (!plannedRows.length) {
    return;
  }

  if (!dryRun && !force) {
    throw new Error('Para actualizar Neon ejecuta con --force. Para probar usa --dry-run.');
  }

  if (!dryRun) {
    const backupPath = writeBackup(plannedRows);
    console.log(`Backup creado: ${backupPath}`);
  }

  let downloadedBytes = 0;
  let compressedBytes = 0;
  let writtenChars = 0;
  let migratedPhotos = 0;

  for (const row of plannedRows) {
    const label = `${row.marca} ${row.modelo}`;
    const nextPhotos = [...(row.fotos ?? [])];
    const indexes = nextPhotos
      .map((photo, index) => (isMigratableUrl(photo) ? index : -1))
      .filter((index) => index >= 0);

    console.log(`- ${label}: ${indexes.length} foto(s)`);

    const convertedPhotos = await mapWithConcurrency(indexes, DEFAULT_CONCURRENCY, async (index) => {
      const sourceUrl = nextPhotos[index];
      const convertedPhoto = await downloadAsDataUrl(sourceUrl);

      downloadedBytes += convertedPhoto.bytes;
      compressedBytes += convertedPhoto.compressedBytes;
      writtenChars += convertedPhoto.dataUrl.length;
      migratedPhotos += 1;

      return {
        index,
        ...convertedPhoto,
      };
    });

    convertedPhotos.forEach(({ index, dataUrl }) => {
      nextPhotos[index] = dataUrl;
    });

    if (!dryRun) {
      await sql`
        UPDATE autos
        SET fotos = ${nextPhotos}
        WHERE id = ${row.id}
      `;
    }
  }

  console.log(
    `${dryRun ? 'Listo para migrar' : 'Migracion finalizada'}: ${migratedPhotos} fotos, ${formatBytes(
      downloadedBytes,
    )} descargados, ${formatBytes(compressedBytes)} comprimidos, ${formatBytes(
      writtenChars,
    )} aprox. escritos en Neon.`,
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
