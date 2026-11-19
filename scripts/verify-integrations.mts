import { config } from 'dotenv';
import { S3Client, HeadBucketCommand } from '@aws-sdk/client-s3';

config({ quiet: true });
const required = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME',
  'GOOGLE_GENERATIVE_AI_API_KEY', 'GROQ_API_KEY'] as const;
const missing = required.filter(name => !process.env[name]);
if (missing.length) throw new Error(`Faltan credenciales de integración: ${missing.join(', ')}`);
const env = process.env as NodeJS.ProcessEnv & Record<typeof required[number], string>;

const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  },
});

const googleModelsUrl = new URL('https://generativelanguage.googleapis.com/v1beta/models');
googleModelsUrl.searchParams.set('key', env.GOOGLE_GENERATIVE_AI_API_KEY);
const [google, groq] = await Promise.all([
  fetch(googleModelsUrl),
  fetch('https://api.groq.com/openai/v1/models', {
    headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` },
  }),
  r2.send(new HeadBucketCommand({ Bucket: env.R2_BUCKET_NAME })),
]);
if (!google.ok) throw new Error(`Google AI respondió ${google.status}`);
if (!groq.ok) throw new Error(`Groq respondió ${groq.status}`);
const [googleBody, groqBody] = await Promise.all([
  google.json() as Promise<{ models?: unknown }>,
  groq.json() as Promise<{ data?: unknown }>,
]);
if (!Array.isArray(googleBody.models) || !googleBody.models.length) throw new Error('Google AI no devolvió modelos');
if (!Array.isArray(groqBody.data) || !groqBody.data.length) throw new Error('Groq no devolvió modelos');
console.log('Integraciones verificadas: R2, Google AI y Groq. No se escribieron datos.');
