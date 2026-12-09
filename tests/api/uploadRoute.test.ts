import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SignJWT } from 'jose';

const { storageMock, autoServiceMock } = vi.hoisted(() => ({
  storageMock: {
    uploadImage: vi.fn(),
    uploadImagePair: vi.fn(),
    readImageForEditing: vi.fn(),
  },
  autoServiceMock: {
    removeOrQueueUnusedImages: vi.fn(),
  },
}));

vi.mock('../../api/_services/storageService.js', () => ({
  uploadImage: storageMock.uploadImage,
  uploadImagePair: storageMock.uploadImagePair,
  readImageForEditing: storageMock.readImageForEditing,
}));

vi.mock('../../api/_services/autoService.js', () => ({
  removeOrQueueUnusedImages: autoServiceMock.removeOrQueueUnusedImages,
}));

import uploadHandler from '../../api/upload.js';
import { createApiResponse, invokeApiRoute } from '../helpers/http.ts';
import { MAX_EDITABLE_IMAGE_BYTES, PHOTO_BINARY_CONTENT_TYPE, photoUploadHeaders } from '../../shared/photoUploadTransport.js';

const createMockResponse = () => createApiResponse<Record<string, unknown>>();

describe('api/upload.js - Subida, Magic Bytes, Autenticación y Eliminación', () => {
  const secretKey = 'test-secret-at-least-thirty-two-characters';
  let validToken: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    process.env.ADMIN_JWT_SECRET = secretKey;
    validToken = await new SignJWT({ username: 'admin' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('centronea').setAudience('centronea-admin').setSubject('admin')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(secretKey));
  });

  describe('Autenticación y Autorización', () => {
    it('exige autenticación para abrir una imagen en el editor', async () => {
      const res = createMockResponse();
      await invokeApiRoute(uploadHandler, { method: 'GET', headers: {}, query: { url: 'https://photos.example/autos/a.webp' } }, res);
      expect(res.statusCode).toBe(401);
      expect(storageMock.readImageForEditing).not.toHaveBeenCalled();
    });

    it('entrega la imagen para edición sólo al admin y sin caché compartida', async () => {
      storageMock.readImageForEditing.mockResolvedValue('data:image/webp;base64,AAAA');
      const res = createMockResponse();
      await invokeApiRoute(uploadHandler, { method: 'GET', headers: { authorization: `Bearer ${validToken}` },
        query: { url: 'https://photos.example/autos/a.webp' } }, res);
      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ dataUrl: 'data:image/webp;base64,AAAA' });
      expect(res.headers['Cache-Control']).toBe('private, no-store');
    });
    it('rechaza con 401 en POST si no se provee token de admin', async () => {
      const req = {
        method: 'POST',
        headers: {},
        body: { dataUrl: 'data:image/webp;base64,AAAA' },
      };
      const res = createMockResponse();

      await invokeApiRoute(uploadHandler, req, res);

      expect(res.statusCode).toBe(401);
      expect(storageMock.uploadImage).not.toHaveBeenCalled();
    });

    it('rechaza con 401 en DELETE si no se provee token de admin', async () => {
      const req = {
        method: 'DELETE',
        headers: {},
        body: { urls: ['https://r2.centronea.com/autos/foto.webp'] },
      };
      const res = createMockResponse();

      await invokeApiRoute(uploadHandler, req, res);

      expect(res.statusCode).toBe(401);
      expect(autoServiceMock.removeOrQueueUnusedImages).not.toHaveBeenCalled();
    });
  });

  describe('Validación de Magic Bytes y Formatos de Imagen', () => {
    it('uses the same immutable key when retrying a JSON upload as binary', async () => {
      const image = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x01]);
      const thumbnail = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
      const dataUrl = (bytes: Buffer) => `data:image/jpeg;base64,${bytes.toString('base64')}`;
      const operation = { id: '00000000-0000-4000-8000-000000000001', index: 0 };
      const authorization = `Bearer ${validToken}`;
      const legacy = createMockResponse();
      const binary = createMockResponse();
      await invokeApiRoute(uploadHandler, { method: 'POST', headers: { authorization },
        body: { dataUrl: dataUrl(image), thumbnailDataUrl: dataUrl(thumbnail), operation } }, legacy);
      await invokeApiRoute(uploadHandler, { method: 'POST', headers: {
        authorization, 'content-type': PHOTO_BINARY_CONTENT_TYPE,
        [photoUploadHeaders.mimeType]: 'image/jpeg', [photoUploadHeaders.fullLength]: String(image.length),
        [photoUploadHeaders.operationId]: operation.id, [photoUploadHeaders.operationIndex]: '0',
      }, body: Buffer.concat([image, thumbnail]) }, binary);
      expect(binary.statusCode).toBe(200);
      expect(legacy.statusCode).toBe(200);
      expect(binary.body.key).toBe(legacy.body.key);
      expect(storageMock.uploadImagePair).toHaveBeenLastCalledWith(
        expect.objectContaining({ buffer: image }), expect.objectContaining({ buffer: thumbnail }), binary.body.key, true,
      );
    });

    it.each([
      { name: 'invalid thumbnail', fullLength: '4', body: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]), status: 400 },
      { name: 'empty thumbnail', fullLength: '4', body: Buffer.from([0xff, 0xd8, 0xff, 0xe0]), status: 400 },
      { name: 'oversized body', fullLength: undefined, body: Buffer.alloc(MAX_EDITABLE_IMAGE_BYTES + 1), status: 413 },
    ])('rejects binary uploads with $name before writing either image', async ({ fullLength, body, status }) => {
      const res = createMockResponse();
      await invokeApiRoute(uploadHandler, { method: 'POST', headers: {
        authorization: `Bearer ${validToken}`, 'content-type': PHOTO_BINARY_CONTENT_TYPE,
        [photoUploadHeaders.mimeType]: 'image/jpeg', [photoUploadHeaders.fullLength]: fullLength,
      }, body }, res);
      expect(res.statusCode).toBe(status);
      expect(storageMock.uploadImagePair).not.toHaveBeenCalled();
      expect(storageMock.uploadImage).not.toHaveBeenCalled();
    });

    it('mantiene la misma clave en los reintentos y separa las posiciones y contenidos', async () => {
      const image = (lastByte: number) => `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, lastByte]).toString('base64')}`;
      const upload = async (index: number, dataUrl: string) => {
        const res = createMockResponse();
        await invokeApiRoute(uploadHandler, { method: 'POST', headers: { authorization: `Bearer ${validToken}` },
          body: { dataUrl, operation: { id: '00000000-0000-4000-8000-000000000001', index } } }, res);
        expect(res.statusCode).toBe(200);
        return res.body.key;
      };
      storageMock.uploadImage.mockImplementation(async (_buffer: Buffer, _mime: string, key: string) => `https://photos.example/${key}`);
      const first = await upload(0, image(0xe0));
      expect(await upload(0, image(0xe0))).toBe(first);
      expect(await upload(1, image(0xe0))).not.toBe(first);
      expect(await upload(0, image(0xe1))).not.toBe(first);
      expect(storageMock.uploadImage).toHaveBeenCalledWith(expect.any(Buffer), 'image/jpeg', first, true);
    });

    it('sube las dos variantes validadas y devuelve solamente la URL original', async () => {
      const dataUrl = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0]).toString('base64')}`;
      storageMock.uploadImagePair.mockResolvedValue('https://photos.example/autos/uploads/photo-full.jpg');
      const res = createMockResponse();
      await invokeApiRoute(uploadHandler, { method: 'POST', headers: { authorization: `Bearer ${validToken}` },
        body: { dataUrl, thumbnailDataUrl: dataUrl } }, res);
      expect(res.statusCode).toBe(200);
      expect(res.body.url).toBe('https://photos.example/autos/uploads/photo-full.jpg');
      expect(res.body).not.toHaveProperty('thumbnailUrl');
      expect(storageMock.uploadImage).not.toHaveBeenCalled();
      expect(storageMock.uploadImagePair).toHaveBeenCalledWith(
        expect.objectContaining({ mimeType: 'image/jpeg', buffer: expect.any(Buffer) }),
        expect.objectContaining({ mimeType: 'image/jpeg', buffer: expect.any(Buffer) }),
        expect.stringMatching(/^autos\/uploads\/foto-[a-f0-9-]{36}-full\.jpg$/)
      );
    });

    it('valida los bytes de la miniatura antes de subir cualquiera de las imágenes', async () => {
      const dataUrl = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0]).toString('base64')}`;
      const res = createMockResponse();
      await invokeApiRoute(uploadHandler, { method: 'POST', headers: { authorization: `Bearer ${validToken}` },
        body: { dataUrl, thumbnailDataUrl: 'data:image/jpeg;base64,YmFk' } }, res);
      expect(res.statusCode).toBe(400);
      expect(storageMock.uploadImage).not.toHaveBeenCalled();
      expect(storageMock.uploadImagePair).not.toHaveBeenCalled();
    });

    it('sube exitosamente una imagen WebP válida con cabecera RIFF...WEBP', async () => {
      // Cabecera WebP: RIFF (4 bytes) + longitud (4 bytes) + WEBP (4 bytes)
      const webpHeader = Buffer.concat([
        Buffer.from('RIFF'),
        Buffer.from([0x20, 0x00, 0x00, 0x00]),
        Buffer.from('WEBP'),
        Buffer.from('VP8 '),
      ]);
      const validWebpDataUrl = `data:image/webp;base64,${webpHeader.toString('base64')}`;

      storageMock.uploadImage.mockResolvedValue('https://r2.centronea.com/autos/foto-test.webp');

      const testUuid = '00000000-0000-4000-8000-000000000001';
      const req = {
        method: 'POST',
        headers: { authorization: `Bearer ${validToken}` },
        body: { dataUrl: validWebpDataUrl, autoId: testUuid },
      };
      const res = createMockResponse();

      await invokeApiRoute(uploadHandler, req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.url).toBe('https://r2.centronea.com/autos/foto-test.webp');
      expect(storageMock.uploadImage).toHaveBeenCalledWith(
        expect.any(Buffer),
        'image/webp',
        expect.stringMatching(/^autos\/00000000-0000-4000-8000-000000000001\/foto-.*\.webp$/)
      );
    });

    it('rechaza con 400 si autoId no es un UUID válido', async () => {
      const webpHeader = Buffer.concat([
        Buffer.from('RIFF'),
        Buffer.from([0x20, 0x00, 0x00, 0x00]),
        Buffer.from('WEBP'),
        Buffer.from('VP8 '),
      ]);
      const validWebpDataUrl = `data:image/webp;base64,${webpHeader.toString('base64')}`;

      const req = {
        method: 'POST',
        headers: { authorization: `Bearer ${validToken}` },
        body: { dataUrl: validWebpDataUrl, autoId: 'not-a-valid-uuid' },
      };
      const res = createMockResponse();

      await invokeApiRoute(uploadHandler, req, res);

      expect(res.statusCode).toBe(400);
      expect(storageMock.uploadImage).not.toHaveBeenCalled();
    });

    it('sube exitosamente una imagen JPEG válida con cabecera 0xFF 0xD8 0xFF', async () => {
      const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
      const validJpegDataUrl = `data:image/jpeg;base64,${jpegHeader.toString('base64')}`;

      storageMock.uploadImage.mockResolvedValue('https://r2.centronea.com/autos/foto-test.jpg');

      const req = {
        method: 'POST',
        headers: { authorization: `Bearer ${validToken}` },
        body: { dataUrl: validJpegDataUrl },
      };
      const res = createMockResponse();

      await invokeApiRoute(uploadHandler, req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(storageMock.uploadImage).toHaveBeenCalledWith(
        expect.any(Buffer),
        'image/jpeg',
        expect.stringMatching(/^autos\/uploads\/foto-.*\.jpg$/)
      );
    });

    it('sube exitosamente una imagen PNG válida con cabecera oficial 137 80 78 71 13 10 26 10', async () => {
      const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
      const validPngDataUrl = `data:image/png;base64,${pngHeader.toString('base64')}`;

      storageMock.uploadImage.mockResolvedValue('https://r2.centronea.com/autos/foto-test.png');

      const req = {
        method: 'POST',
        headers: { authorization: `Bearer ${validToken}` },
        body: { dataUrl: validPngDataUrl },
      };
      const res = createMockResponse();

      await invokeApiRoute(uploadHandler, req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(storageMock.uploadImage).toHaveBeenCalledWith(
        expect.any(Buffer),
        'image/png',
        expect.stringMatching(/^autos\/uploads\/foto-.*\.png$/)
      );
    });

    it('rechaza con 400 si el mimeType dice image/webp pero los bytes son texto o script malicioso', async () => {
      const fakeWebpBytes = Buffer.from('<script>alert("hacked")</script>');
      const fakeDataUrl = `data:image/webp;base64,${fakeWebpBytes.toString('base64')}`;

      const req = {
        method: 'POST',
        headers: { authorization: `Bearer ${validToken}` },
        body: { dataUrl: fakeDataUrl },
      };
      const res = createMockResponse();

      await invokeApiRoute(uploadHandler, req, res);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe('El contenido no corresponde al formato de imagen.');
      expect(storageMock.uploadImage).not.toHaveBeenCalled();
    });

    it('rechaza con 400 si el formato del dataUrl está malformado', async () => {
      const req = {
        method: 'POST',
        headers: { authorization: `Bearer ${validToken}` },
        body: { dataUrl: 'https://not-a-data-url.com/image.jpg' },
      };
      const res = createMockResponse();

      await invokeApiRoute(uploadHandler, req, res);

      expect(res.statusCode).toBe(400);
      expect(res.body.error).toBe('Formato de imagen inválido.');
      expect(storageMock.uploadImage).not.toHaveBeenCalled();
    });
  });

  describe('DELETE - Eliminación de Imágenes en R2', () => {
    it('impide borrar una miniatura directamente y eludir las referencias del original', async () => {
      const res = createMockResponse();
      await invokeApiRoute(uploadHandler, { method: 'DELETE', headers: { authorization: `Bearer ${validToken}` }, body: {
        urls: ['https://photos.example/autos/uploads/foto-00000000-0000-4000-8000-000000000001-thumb.webp'],
      } }, res);
      expect(res.statusCode).toBe(400);
      expect(autoServiceMock.removeOrQueueUnusedImages).not.toHaveBeenCalled();
    });

    it('elimina imágenes delegando en removeOrQueueUnusedImages con autorización', async () => {
      autoServiceMock.removeOrQueueUnusedImages.mockResolvedValue({ ok: true });

      const urlsToDelete = ['https://r2.centronea.com/autos/1.webp', 'https://r2.centronea.com/autos/2.webp'];
      const req = {
        method: 'DELETE',
        headers: { authorization: `Bearer ${validToken}` },
        body: { urls: urlsToDelete },
      };
      const res = createMockResponse();

      await invokeApiRoute(uploadHandler, req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ ok: true });
      expect(autoServiceMock.removeOrQueueUnusedImages).toHaveBeenCalledWith(urlsToDelete);
    });
  });
});
