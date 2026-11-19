import { config } from 'dotenv';
import { assertServerOnlySecrets } from './security-env.mts';

config({ quiet: true });
assertServerOnlySecrets(process.env);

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
] as const;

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

const { CRON_SECRET, ADMIN_JWT_SECRET, ADMIN_PASSWORD, DATABASE_URL, R2_PUBLIC_URL } = process.env as
  NodeJS.ProcessEnv & Record<typeof required[number], string>;

if (!/^[\x21-\x7e]{16,}$/.test(CRON_SECRET)) {
  console.error('❌ CRON_SECRET debe tener al menos 16 caracteres ASCII visibles, sin espacios ni saltos de línea.');
  process.exit(1);
}

if (new TextEncoder().encode(ADMIN_JWT_SECRET).length < 32 || ADMIN_PASSWORD.length < 16) {
  console.error('❌ ADMIN_JWT_SECRET debe tener al menos 32 bytes y ADMIN_PASSWORD al menos 16 caracteres.');
  process.exit(1);
}
if (CRON_SECRET === ADMIN_JWT_SECRET || CRON_SECRET === ADMIN_PASSWORD) {
  console.error('❌ CRON_SECRET debe ser independiente de las credenciales administrativas.');
  process.exit(1);
}
try {
  const database = new URL(DATABASE_URL);
  const media = new URL(R2_PUBLIC_URL);
  if (!['postgres:', 'postgresql:'].includes(database.protocol) ||
      !['require', 'verify-full'].includes(database.searchParams.get('sslmode') ?? '') ||
      media.protocol !== 'https:' || media.username || media.password || media.search || media.hash) throw new Error('Invalid URL');
} catch {
  console.error('❌ DATABASE_URL debe exigir TLS y R2_PUBLIC_URL debe ser HTTPS sin credenciales, query ni fragmento.');
  process.exit(1);
}

for (const name of ['GEMINI_CHAT_THINKING_LEVEL', 'GEMINI_PARSE_THINKING_LEVEL']) {
  const level = process.env[name];
  if (level && !['minimal', 'low', 'medium', 'high'].includes(level)) {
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

const rateRedisUrl = process.env.RATE_LIMIT_REDIS_REST_URL;
const rateRedisToken = process.env.RATE_LIMIT_REDIS_REST_TOKEN;
if (Boolean(rateRedisUrl) !== Boolean(rateRedisToken)) {
  console.error('❌ Configurar ambas variables RATE_LIMIT_REDIS_REST_URL y RATE_LIMIT_REDIS_REST_TOKEN.');
  process.exit(1);
}
if (rateRedisUrl) {
  try { if (new URL(rateRedisUrl).protocol !== 'https:') throw new Error('HTTPS required'); }
  catch {
    console.error('❌ RATE_LIMIT_REDIS_REST_URL debe ser HTTPS.');
    process.exit(1);
  }
}
if (rateRedisUrl || loginRedisUrl) console.log('✅ Límites compartidos de IA configurados (conectividad no verificada).');
else console.log('ℹ️ Chat y voz con límites por instancia; falta configurar Redis para compartirlos en Vercel.');
