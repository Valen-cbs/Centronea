import { neon } from '@neondatabase/serverless';
import fs from 'fs';

function readDatabaseUrl() {
  const env = fs.readFileSync('.env', 'utf8');
  const match = env.match(/^(?:VITE_NEON_DATABASE_URL|DATABASE_URL)=(.*)$/m);
  const databaseUrl = match?.[1]?.trim().replace(/^"|"$/g, '');

  if (!databaseUrl) {
    throw new Error('Falta VITE_NEON_DATABASE_URL o DATABASE_URL en .env.');
  }

  return databaseUrl;
}

async function main() {
  console.log('🚀 Iniciando backup de seguridad de Neon (modo seguro por lotes)...');
  const sql = neon(readDatabaseUrl(), { disableWarningInBrowsers: true });

  const idRows = await sql`SELECT id, marca, modelo FROM autos ORDER BY id ASC`;
  console.log(`📋 Se encontraron ${idRows.length} vehículos en la base de datos.`);

  const allRows = [];
  let processed = 0;

  for (const car of idRows) {
    process.stdout.write(`\r[${++processed}/${idRows.length}] Respaldando: ${car.marca} ${car.modelo} (ID: ${car.id})...`);
    const [fullRow] = await sql`SELECT * FROM autos WHERE id = ${car.id}`;
    if (fullRow) {
      allRows.push(fullRow);
    }
  }

  console.log('\n📦 Escribiendo archivo de backup local...');
  const backupDirectory = 'backups';
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = `${backupDirectory}/backup-neon-autos-${timestamp}.json`;

  fs.mkdirSync(backupDirectory, { recursive: true });
  fs.writeFileSync(backupPath, JSON.stringify(allRows, null, 2), 'utf8');

  const stats = fs.statSync(backupPath);
  const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);

  console.log(`\n✅ Backup completado exitosamente:`);
  console.log(`- Archivo: ${backupPath}`);
  console.log(`- Vehículos respaldados: ${allRows.length}`);
  console.log(`- Tamaño del backup: ${sizeMb} MB`);
}

main().catch((error) => {
  console.error('\n❌ Error realizando el backup:', error);
  process.exitCode = 1;
});
