import { config } from 'dotenv';

config({ quiet: true });

const required = [
  'DATABASE_URL',
  'ADMIN_USERNAME',
  'ADMIN_PASSWORD',
  'ADMIN_JWT_SECRET',
  'CRON_SECRET',
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET_NAME',
  'R2_PUBLIC_URL',
  'GOOGLE_GENERATIVE_AI_API_KEY',
];

const optionalRecommended = [
  'GROQ_API_KEY',
  'GEMINI_CHAT_MODEL',
  'GEMINI_FALLBACK_MODEL',
  'GEMINI_PARSE_MODEL',
  'GEMINI_PARSE_FALLBACK_MODEL',
  'GEMINI_CHAT_THINKING_LEVEL',
  'GEMINI_PARSE_THINKING_LEVEL',
];

const missing = required.filter(name => !process.env[name]);
if (missing.length) {
  console.error(`❌ Faltan variables requeridas de entorno: ${missing.join(', ')}`);
  process.exit(1);
}

if (!/^[\x21-\x7e]{16,}$/.test(process.env.CRON_SECRET)) {
  console.error('❌ CRON_SECRET debe tener al menos 16 caracteres ASCII visibles, sin espacios ni saltos de línea.');
  process.exit(1);
}

for (const name of ['GEMINI_CHAT_THINKING_LEVEL', 'GEMINI_PARSE_THINKING_LEVEL']) {
  if (process.env[name] && !['minimal', 'low', 'medium', 'high'].includes(process.env[name])) {
    console.error(`❌ ${name} debe ser minimal, low, medium o high.`);
    process.exit(1);
  }
}

const missingRecommended = optionalRecommended.filter(name => !process.env[name]);
console.log(`✅ Variables críticas de entorno verificadas con éxito (${required.length}/${required.length}).`);
if (missingRecommended.length) {
  console.log(`ℹ️ Variables recomendadas no configuradas (adoptan valores por defecto): ${missingRecommended.join(', ')}`);
} else {
  console.log(`✅ Variables recomendadas y de aceleración configuradas (${optionalRecommended.length}/${optionalRecommended.length}).`);
}

const loginRedisUrl = process.env.LOGIN_REDIS_REST_URL;
const loginRedisToken = process.env.LOGIN_REDIS_REST_TOKEN;
if (Boolean(loginRedisUrl) !== Boolean(loginRedisToken)) {
  console.error('❌ Configurar ambas variables LOGIN_REDIS_REST_URL y LOGIN_REDIS_REST_TOKEN.');
  process.exit(1);
}
if (loginRedisUrl && loginRedisToken) {
  try {
    if (new URL(loginRedisUrl).protocol !== 'https:') throw new Error('HTTPS required');
  } catch {
    console.error('❌ LOGIN_REDIS_REST_URL debe ser una URL HTTPS válida.');
    process.exit(1);
  }
  console.log('✅ Protección compartida del login configurada (conectividad no verificada).');
} else {
  console.log('ℹ️ Login con bloqueo local por instancia. Configurar LOGIN_REDIS_REST_URL y LOGIN_REDIS_REST_TOKEN para compartir bloqueos en Vercel.');
}
