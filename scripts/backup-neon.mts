import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';
import { config } from 'dotenv';

config({ quiet: true });

function readDatabaseUrl() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('Falta DATABASE_URL en el entorno.');
  }
  return databaseUrl;
}

async function main() {
  console.log('Iniciando respaldo consistente de autos y configuración...');
  const sql = neon(readDatabaseUrl(), { disableWarningInBrowsers: true });

  // Un mismo snapshot MVCC impide mezclar versiones si se edita durante el backup.
  const [allRows, settings] = await sql.transaction([
    sql`SELECT * FROM autos ORDER BY id ASC`,
    sql`SELECT clave, valor, actualizado_en FROM configuracion ORDER BY clave`,
  ], { isolationLevel: 'RepeatableRead', readOnly: true });

  console.log('\n📦 Escribiendo archivo de backup local...');
  const backupDirectory = 'backups';
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = `${backupDirectory}/backup-neon-autos-${timestamp}.json`;

  fs.mkdirSync(backupDirectory, { recursive: true });
  fs.writeFileSync(backupPath, JSON.stringify(allRows, null, 2), { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  // Mantener el formato histórico del archivo de autos y respaldar también la guía/configuración.
  const configPath = `${backupDirectory}/backup-neon-config-${timestamp}.json`;
  fs.writeFileSync(configPath, JSON.stringify(settings, null, 2), { encoding: 'utf8', flag: 'wx', mode: 0o600 });

  const stats = fs.statSync(backupPath);
  const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);

  console.log(`\n✅ Backup completado exitosamente:`);
  console.log(`- Archivo: ${backupPath}`);
  console.log(`- Vehículos respaldados: ${allRows.length}`);
  console.log(`- Configuración: ${configPath}`);
  console.log(`- Tamaño del backup: ${sizeMb} MB`);
}

main().catch((error: unknown) => {
  const name = error instanceof Error ? error.name : 'Error';
  console.error('\nError realizando el backup:', name);
  process.exitCode = 1;
});
