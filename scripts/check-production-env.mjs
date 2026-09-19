if (process.env.VERCEL_ENV !== 'production' && process.env.NODE_ENV !== 'production') {
  console.log('Validación de entorno productivo omitida fuera de producción.');
  process.exit(0);
}

const required = [
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'CRON_SECRET',
];
const missing = required.filter(name => !process.env[name]);
if (missing.length) {
  console.error(`Faltan variables productivas requeridas: ${missing.join(', ')}`);
  process.exit(1);
}
console.log('Redis compartido y cron de reconciliación configurados.');
