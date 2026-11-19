import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';
import { scanCarForFinancing } from '../api/_services/flyerAnalysisService.ts';

interface CarForFlyerScan {
  id: string;
  marca: string;
  modelo: string;
  anio: number | null;
  fotos: string[] | null;
  financiacion_detalle: string | null;
}

config({ quiet: true });

const databaseUrl = process.env.DATABASE_URL || process.env.VITE_NEON_DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL no configurada.');

const googleKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
if (!googleKey) throw new Error('GOOGLE_GENERATIVE_AI_API_KEY no configurada.');

const sql = neon(databaseUrl);

console.log('🚀 Iniciando análisis y migración de flyers de financiación para todos los vehículos...');
const startTime = Date.now();

const cars = await sql`
  SELECT id, marca, modelo, anio, fotos, financiacion_detalle
  FROM autos
  WHERE deleted_at IS NULL
  ORDER BY updated_at DESC
` as CarForFlyerScan[];

console.log(`📋 Total de autos activos a evaluar: ${cars.length}`);

let detectedCount = 0;
let emptyCount = 0;
let errorCount = 0;

for (let i = 0; i < cars.length; i++) {
  const car = cars[i];
  const label = `${car.marca} ${car.modelo} (${car.anio})`;
  const progress = `[${i + 1}/${cars.length}]`;

  if (!car.fotos || car.fotos.length === 0) {
    console.log(`${progress} ⚪ ${label}: Sin fotos, omitiendo.`);
    emptyCount++;
    continue;
  }

  const force = process.argv.includes('--force');
  if (!force && car.financiacion_detalle) {
    console.log(`${progress} ⏩ ${label}: Ya cuenta con financiación analizada previamente, omitiendo.`);
    detectedCount++;
    continue;
  }

  try {
    process.stdout.write(`${progress} ⏳ Evaluando ${label} (${car.fotos.length} fotos)... `);
    const summary = await scanCarForFinancing(car.id, car.fotos);

    if (summary) {
      console.log('✅ Flyer detectado y guardado.');
      detectedCount++;
    } else {
      console.log('⚪ Sin flyer de financiación.');
      emptyCount++;
    }
  } catch (err) {
    console.log(`❌ Error: ${err instanceof Error ? err.message : String(err)}`);
    errorCount++;
  }

  // Pausa preventiva de 2.5 segundos para respetar los límites de RPM de la API de Google
  await new Promise((resolve) => setTimeout(resolve, 2500));
}

const duration = ((Date.now() - startTime) / 1000).toFixed(1);
console.log('\n==================================================');
console.log('🏁 Migración finalizada con éxito:');
console.log(`- Tiempo total: ${duration}s`);
console.log(`- Autos con flyer detectado: ${detectedCount}`);
console.log(`- Autos sin flyer (o sin fotos): ${emptyCount}`);
console.log(`- Errores: ${errorCount}`);
console.log('==================================================\n');
