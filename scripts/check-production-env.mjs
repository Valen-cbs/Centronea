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
];

const missing = required.filter(name => !process.env[name]);
if (missing.length) {
  console.error(`❌ Faltan variables requeridas de entorno: ${missing.join(', ')}`);
  process.exit(1);
}

const missingRecommended = optionalRecommended.filter(name => !process.env[name]);
console.log(`✅ Variables críticas de entorno verificadas con éxito (${required.length}/${required.length}).`);
if (missingRecommended.length) {
  console.log(`ℹ️ Variables recomendadas no configuradas (adoptan valores por defecto): ${missingRecommended.join(', ')}`);
} else {
  console.log(`✅ Variables recomendadas y de aceleración configuradas (${optionalRecommended.length}/${optionalRecommended.length}).`);
}
