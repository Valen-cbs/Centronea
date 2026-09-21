import { neon } from '@neondatabase/serverless';
import fs from 'fs';

function readDatabaseUrl() {
  if (!fs.existsSync('.env')) {
    throw new Error('Archivo .env no encontrado.');
  }
  const env = fs.readFileSync('.env', 'utf8');
  const match = env.match(/^(?:DATABASE_URL|VITE_NEON_DATABASE_URL)=(.*)$/m);
  const databaseUrl = match?.[1]?.trim().replace(/^"|"$/g, '');

  if (!databaseUrl) {
    throw new Error('Falta DATABASE_URL o VITE_NEON_DATABASE_URL en .env.');
  }

  return databaseUrl;
}

async function main() {
  console.log('🚀 Verificando y creando índices de alto rendimiento en Neon DB...\n');
  const sql = neon(readDatabaseUrl(), { disableWarningInBrowsers: true });

  console.log('1. Habilitando extensión pg_trgm (búsqueda de texto difuso de alto rendimiento)...');
  await sql`CREATE EXTENSION IF NOT EXISTS pg_trgm;`;

  console.log('2. Creando índices en tabla autos...');
  await sql`CREATE INDEX IF NOT EXISTS idx_autos_estado ON autos (estado);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_autos_estado_id ON autos (estado, id DESC);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_autos_precio ON autos (precio);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_autos_precio_ars ON autos (precio_ars);`;
  await sql`CREATE INDEX IF NOT EXISTS idx_autos_anio ON autos (anio);`;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_autos_search_trgm ON autos USING gin (
      (marca || ' ' || modelo || ' ' || COALESCE(anio::text, '')) gin_trgm_ops
    );
  `;
  await sql`
    CREATE INDEX IF NOT EXISTS idx_autos_available_agent ON autos (updated_at DESC, id DESC)
    WHERE estado IS NULL OR estado != 'Vendido';
  `;

  console.log('3. Creando índices en tabla chat_logs...');
  await sql`CREATE INDEX IF NOT EXISTS idx_chat_logs_creado_en ON chat_logs (creado_en DESC);`;

  console.log('\n🔍 Verificando índices existentes en schema public:');
  const indexes = await sql`
    SELECT tablename, indexname, indexdef
    FROM pg_indexes
    WHERE schemaname = 'public'
    ORDER BY tablename, indexname;
  `;

  indexes.forEach((idx) => {
    console.log(`  - [${idx.tablename}] ${idx.indexname}`);
  });

  console.log('\n✅ Todos los índices de alto rendimiento están activos y optimizados.');
}

main().catch((err) => {
  console.error('❌ Error configurando índices:', err);
  process.exit(1);
});
