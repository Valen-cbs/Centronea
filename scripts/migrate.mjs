import { readdir, readFile } from 'node:fs/promises';
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ quiet: true });
const databaseUrl = process.env.DATABASE_URL || process.env.VITE_NEON_DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL no configurada');

const sql = neon(databaseUrl);
const migrationsDir = new URL('../migrations', import.meta.url);
const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();

for (const file of files) {
  const fileUrl = new URL(`../migrations/${file}`, import.meta.url);
  const migration = await readFile(fileUrl, 'utf8');
  // Neon HTTP driver no acepta múltiples sentencias DDL en un solo query.
  // Ejecutamos cada statement por separado (IF NOT EXISTS hace las operaciones idempotentes).
  const statements = migration.split(';').map((s) => s.trim()).filter(Boolean);
  for (const stmt of statements) {
    await sql.query(stmt);
  }
  console.log(`✓ Migración aplicada: ${file}`);
}
