import { readdir, readFile } from 'node:fs/promises';
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ quiet: true });
const databaseUrl = process.env.DATABASE_URL || process.env.VITE_NEON_DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL no configurada');

const sql = neon(databaseUrl);
const migrationsDir = new URL('../migrations', import.meta.url);
const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();

function splitSqlStatements(sqlText) {
  const statements = [];
  let current = '';
  let inDollarQuote = false;

  const lines = sqlText.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!current && trimmed.startsWith('--')) continue;

    const dollarMatches = line.match(/\$\$/g);
    if (dollarMatches && dollarMatches.length % 2 !== 0) {
      inDollarQuote = !inDollarQuote;
    }

    if (!inDollarQuote && line.includes(';')) {
      const parts = line.split(';');
      for (let i = 0; i < parts.length - 1; i++) {
        current += (current ? '\n' : '') + parts[i];
        if (current.trim()) {
          statements.push(current.trim());
        }
        current = '';
      }
      current = parts[parts.length - 1];
    } else {
      current += (current ? '\n' : '') + line;
    }
  }
  if (current.trim()) {
    statements.push(current.trim());
  }
  return statements;
}

for (const file of files) {
  const fileUrl = new URL(`../migrations/${file}`, import.meta.url);
  const migration = await readFile(fileUrl, 'utf8');
  // Neon HTTP driver no acepta múltiples sentencias DDL en un solo query.
  // Ejecutamos cada statement por separado (IF NOT EXISTS hace las operaciones idempotentes).
  const statements = splitSqlStatements(migration);
  for (const stmt of statements) {
    await sql.query(stmt);
  }
  console.log(`✓ Migración aplicada: ${file}`);
}
