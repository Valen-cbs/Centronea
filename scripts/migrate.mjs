import { readFile } from 'node:fs/promises';
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ quiet: true });
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL no configurada');
const sql = neon(process.env.DATABASE_URL);
const migration = await readFile(new URL('../migrations/001_media_cleanup_jobs.sql', import.meta.url), 'utf8');
// Neon HTTP driver no acepta múltiples sentencias DDL en un solo query.
// Ejecutamos cada statement por separado (IF NOT EXISTS hace las operaciones idempotentes).
const statements = migration.split(';').map(s => s.trim()).filter(Boolean);
for (const stmt of statements) {
  await sql.query(stmt);
}
console.log('✓ Migración de cola de limpieza aplicada.');
