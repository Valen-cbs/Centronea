import { neon } from '@neondatabase/serverless';
import fs from 'node:fs';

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
  console.log('🚀 Creando tabla chat_logs en Neon DB...');
  const sql = neon(readDatabaseUrl(), { disableWarningInBrowsers: true });

  await sql`
    CREATE TABLE IF NOT EXISTS chat_logs (
      id SERIAL PRIMARY KEY,
      ip_usuario TEXT,
      session_id TEXT,
      mensaje_usuario TEXT,
      respuesta_ia TEXT,
      modelo_usado TEXT,
      flag_riesgo BOOLEAN DEFAULT FALSE,
      metadata JSONB,
      creado_en TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `;

  console.log('✅ Tabla chat_logs creada o verificada exitosamente.');
}

main().catch((err: unknown) => {
  console.error('❌ Error creando tabla chat_logs:', err);
  process.exit(1);
});
