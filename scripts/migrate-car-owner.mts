import { readFile } from 'node:fs/promises';
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ quiet: true });
const databaseUrl = process.env.DATABASE_URL || process.env.VITE_NEON_DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL no configurada');
const sql = neon(databaseUrl);
await sql.query(await readFile(new URL('../migrations/011_car_owner.sql', import.meta.url), 'utf8'));
const [summary] = await sql`SELECT COUNT(*)::int AS total,
  COUNT(*) FILTER (WHERE propietario IS NULL AND propietario_entidad IS NULL)::int AS sin_asignar
  FROM autos` as { total: number; sin_asignar: number }[];
console.log('Migración de propietario aplicada:', summary);
