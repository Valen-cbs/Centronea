import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { jwtVerify } from 'jose';

function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error('Configuración de Cloudflare R2 incompleta en el servidor.');
  }

  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
}

async function verifyToken(req) {
  const jwtSecret = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET;
  if (!jwtSecret) throw new Error('JWT_SECRET no configurado');

  const auth = req.headers.authorization ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) throw new Error('No autorizado');

  const secret = new TextEncoder().encode(jwtSecret);
  await jwtVerify(token, secret);
}

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  try {
    await verifyToken(req);
  } catch {
    return res.status(401).json({ error: 'No autorizado. Inicia sesión nuevamente.' });
  }

  const { dataUrl, autoId } = req.body ?? {};

  if (!dataUrl || typeof dataUrl !== 'string') {
    return res.status(400).json({ error: 'Falta la imagen' });
  }

  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    return res.status(400).json({ error: 'Formato de imagen inválido' });
  }

  const mimeType = match[1];
  const buffer = Buffer.from(match[2], 'base64');
  let ext = 'jpg';
  if (mimeType.includes('png')) ext = 'png';
  else if (mimeType.includes('webp')) ext = 'webp';

  const folder = autoId ? `autos/${autoId}` : 'autos/uploads';
  const key = `${folder}/foto-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 7)}.${ext}`;

  try {
    const r2 = getR2Client();
    const bucketName = process.env.R2_BUCKET_NAME || 'centronea-fotos';
    const publicBase = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');

    await r2.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );

    const publicUrl = `${publicBase}/${key}`;
    return res.status(200).json({ ok: true, url: publicUrl, key });
  } catch (err) {
    console.error('Error subiendo imagen a R2:', err);
    return res.status(500).json({ error: err.message || 'Error al guardar la imagen en R2' });
  }
}
