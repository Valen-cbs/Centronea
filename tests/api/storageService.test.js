import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock('@aws-sdk/client-s3', () => ({ S3Client: class { send = send; }, PutObjectCommand: class { constructor(input){this.input=input;} }, DeleteObjectsCommand: class { constructor(input){this.input=input;} } }));
import { deleteImagesFromR2, uploadImage, resetR2ClientForTests } from '../../api/_services/storageService.js';
beforeEach(() => { resetR2ClientForTests(); send.mockReset().mockResolvedValue({}); for(const key of ['R2_ACCOUNT_ID','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY','R2_BUCKET_NAME']) vi.stubEnv(key,'test'); vi.stubEnv('R2_PUBLIC_URL','https://photos.example'); });
afterEach(() => { resetR2ClientForTests(); vi.unstubAllEnvs(); });
it('rejects foreign domains and lookalike URL prefixes', async () => {
  for(const url of ['https://foreign.example/autos/a.webp','https://photos.example.evil/autos/a.webp','https://photos.example/private/key']) {
    await expect(deleteImagesFromR2([url])).rejects.toMatchObject({status:400});
  }
  expect(send).not.toHaveBeenCalled();
});
it('propagates per-object R2 deletion errors', async () => {
  send.mockResolvedValue({ Errors: [{ Key:'autos/a.webp',Code:'AccessDenied' }] });
  await expect(deleteImagesFromR2(['https://photos.example/autos/a.webp'])).rejects.toThrow('No se pudieron');
});
it('does not upload without a usable public base URL', async () => {
  vi.stubEnv('R2_PUBLIC_URL','');
  await expect(uploadImage(Buffer.from('x'),'image/webp','autos/a.webp')).rejects.toMatchObject({status:503});
  expect(send).not.toHaveBeenCalled();
});
it('does not upload without a configured bucket name', async () => {
  vi.stubEnv('R2_BUCKET_NAME','');
  await expect(uploadImage(Buffer.from('x'),'image/webp','autos/a.webp')).rejects.toThrow();
  expect(send).not.toHaveBeenCalled();
});
