import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';

// Cargar variables de entorno desde .env si no están en process.env
function loadEnv() {
  if (fs.existsSync('.env')) {
    const env = fs.readFileSync('.env', 'utf8');
    env.split('\n').forEach((line) => {
      const match = line.match(/^([^#=]+)=(.*)$/);
      if (match) {
        const key = match[1].trim();
        const value = match[2].trim().replace(/^"|"$/g, '');
        if (!process.env[key]) {
          process.env[key] = value;
        }
      }
    });
  }
}

loadEnv();

const DATABASE_URL = process.env.DATABASE_URL || process.env.VITE_NEON_DATABASE_URL;
const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME;
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL?.replace(/\/$/, '');

if (!DATABASE_URL) throw new Error('Falta DATABASE_URL en .env');
if (!R2_BUCKET_NAME) throw new Error('Falta R2_BUCKET_NAME en .env');
if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_PUBLIC_URL) {
  throw new Error('Faltan credenciales de Cloudflare R2 en .env (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_PUBLIC_URL)');
}

const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
  },
});

const sql = neon(DATABASE_URL, { disableWarningInBrowsers: true });

function parseDataUrl(dataUrl: string) {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;

  const mimeType = match[1];
  const base64Data = match[2];
  const buffer = Buffer.from(base64Data, 'base64');

  let ext = 'jpg';
  if (mimeType.includes('png')) ext = 'png';
  else if (mimeType.includes('webp')) ext = 'webp';
  else if (mimeType.includes('jpeg')) ext = 'jpg';

  return { mimeType, buffer, ext };
}

function normalizeCarPhotos(photos: unknown): string[] {
  if (!photos) return [];
  if (Array.isArray(photos)) return photos as string[];
  if (typeof photos === 'string') {
    try {
      const parsed: unknown = JSON.parse(photos);
      return Array.isArray(parsed) ? parsed as string[] : [photos];
    } catch {
      return [photos];
    }
  }
  return [];
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has('--dry-run');

  console.log(`\n🚀 ${dryRun ? '[MODO SIMULACIÓN (DRY-RUN)]' : '[MIGRACIÓN REAL]'} Iniciando proceso Neon ➔ Cloudflare R2...`);
  console.log(`📦 Bucket R2 destino: ${R2_BUCKET_NAME}`);
  console.log(`🌐 URL Pública: ${R2_PUBLIC_URL}`);

  // Test de conexión con R2 subiendo un archivo ping
  if (!dryRun) {
    try {
      console.log('📡 Verificando conexión con Cloudflare R2...');
      await r2.send(new PutObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: '_test_connection.txt',
        Body: 'Connection OK from Centronea migration script',
        ContentType: 'text/plain',
      }));
      console.log('✅ Conexión con Cloudflare R2 exitosa.');
    } catch (err) {
      console.error('❌ Error conectando a Cloudflare R2:', err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  }

  const carsList = await sql`SELECT id, marca, modelo FROM autos ORDER BY id ASC`;
  console.log(`📋 ${carsList.length} vehículos encontrados en Neon.\n`);

  let totalMigratedPhotos = 0;
  let totalBytesUploaded = 0;
  let carsUpdated = 0;

  for (let i = 0; i < carsList.length; i++) {
    const car = carsList[i];
    const [row] = await sql`SELECT id, marca, modelo, fotos FROM autos WHERE id = ${car.id}`;
    if (!row) continue;

    const rawPhotos = normalizeCarPhotos(row.fotos);
    let carNeedsUpdate = false;
    const nextPhotos = [];

    console.log(`[${i + 1}/${carsList.length}] ${row.marca} ${row.modelo} (ID: ${row.id}) - ${rawPhotos.length} foto(s):`);

    for (let pIdx = 0; pIdx < rawPhotos.length; pIdx++) {
      const photo = rawPhotos[pIdx];

      if (typeof photo === 'string' && photo.startsWith('data:image/')) {
        const parsed = parseDataUrl(photo);
        if (!parsed) {
          console.warn(`  ⚠️ Foto ${pIdx + 1} tiene formato data: inválido, se conserva.`);
          nextPhotos.push(photo);
          continue;
        }

        const key = `autos/${row.id}/foto-${pIdx + 1}-${Date.now().toString(36)}.${parsed.ext}`;
        const finalUrl = `${R2_PUBLIC_URL}/${key}`;

        if (!dryRun) {
          await r2.send(new PutObjectCommand({
            Bucket: R2_BUCKET_NAME,
            Key: key,
            Body: parsed.buffer,
            ContentType: parsed.mimeType,
            CacheControl: 'public, max-age=31536000, immutable',
          }));
        }

        totalBytesUploaded += parsed.buffer.length;
        totalMigratedPhotos++;
        carNeedsUpdate = true;
        nextPhotos.push(finalUrl);

        console.log(`  ✓ Foto ${pIdx + 1}: ${(parsed.buffer.length / 1024).toFixed(1)} KB ➔ R2: ${finalUrl}`);
      } else {
        // Ya es URL pública o externa
        console.log(`  - Foto ${pIdx + 1}: Ya es URL (${photo.slice(0, 45)}...), se conserva.`);
        nextPhotos.push(photo);
      }
    }

    if (carNeedsUpdate) {
      if (!dryRun) {
        await sql`
          UPDATE autos
          SET fotos = ${nextPhotos}
          WHERE id = ${row.id}
        `;
      }
      carsUpdated++;
      console.log(`  💾 Vehículo ${row.id} actualizado en Neon con URLs limpias.\n`);
    } else {
      console.log(`  ℹ️ No requirió cambios.\n`);
    }
  }

  const uploadedMb = (totalBytesUploaded / (1024 * 1024)).toFixed(2);
  console.log('====================================================');
  console.log(`🎉 ${dryRun ? 'Simulación finalizada' : '¡MIGRACIÓN A CLOUDFLARE R2 COMPLETADA CON ÉXITO!'}`);
  console.log(`- Fotos migradas a R2: ${totalMigratedPhotos}`);
  console.log(`- Datos transferidos: ${uploadedMb} MB`);
  console.log(`- Vehículos optimizados en Neon: ${carsUpdated} de ${carsList.length}`);
  console.log(`- Ancho de banda en Cloudflare: $0.00 (Egress ilimitado)`);
  console.log('====================================================');
}

main().catch((err: unknown) => {
  console.error('\n❌ Error durante la migración:', err);
  process.exit(1);
});
