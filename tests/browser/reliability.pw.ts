import { expect, test, type Page } from '@playwright/test';

const fixturePhoto = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j/90AAAAASUVORK5CYII=', 'base64');
const adminToken = 'isolated-browser-session';
const vehicleId = '10000000-0000-4000-8000-000000000001';

async function mockFleet(page: Page, origin: string) {
  const originalPhoto = `${origin}/fixtures/original.png`;
  const uploadedPhoto = `${origin}/fixtures/uploaded.png`;
  const rows = Array.from({ length: 24 }, (_, index) => ({
    id: `10000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    marca: 'Ford', modelo: `Prueba ${index + 1}`, anio: 2022, estado: 'Usado', tipo_vehiculo: 'auto',
    kilometros: 1000 + index, precio: 28500 - index * 100, fotos: [originalPhoto], fotos_total: 1, revision: '1',
  }));
  let version = '1';
  const catalogReads: string[] = [];
  const uploads: unknown[] = [];
  const saves: unknown[] = [];
  let catalogGate: Promise<void> | undefined;
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.startsWith('/fixtures/')) return route.fulfill({ contentType: 'image/png', body: fixturePhoto });
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const authorization = request.headers().authorization;
    const isAdmin = authorization === `Bearer ${adminToken}`;

    if (url.pathname === '/api/login' && request.method() === 'POST') {
      const input = request.postDataJSON();
      return input.username === 'browser-test' && input.password === 'browser-fixture-password'
        ? route.fulfill({ json: { token: adminToken, username: input.username } })
        : route.fulfill({ status: 401, json: { error: 'Credenciales incorrectas' } });
    }
    if (url.pathname === '/api/config') {
      return route.fulfill({ json: { usd_to_ars_rate: '1500', catalog_version: version } });
    }
    if (url.pathname === '/api/autos') {
      if (!isAdmin) {
        catalogReads.push(url.pathname + url.search);
        await catalogGate;
      }
      return route.fulfill({ json: {
        data: isAdmin ? rows : rows.slice(0, 12), catalogData: rows, total: rows.length, version, exchangeRate: 1500,
      } });
    }
    if (url.pathname === '/api/upload' && request.method() === 'POST' && isAdmin) {
      uploads.push(request.postDataJSON());
      return route.fulfill({ json: { ok: true, url: uploadedPhoto } });
    }
    if (url.pathname === `/api/autos/${vehicleId}`) {
      if (request.method() === 'PUT' && isAdmin) {
        const payload = request.postDataJSON();
        saves.push(payload);
        version = '2';
        rows[0] = { ...rows[0], modelo: payload.modelo, fotos: payload.fotos, revision: version };
        return route.fulfill({ json: { ok: true, version, cleanupPending: false } });
      }
      if (request.method() === 'GET') return route.fulfill({ json: rows[0] });
    }
    if (url.pathname === `/api/autos/${vehicleId}/fotos`) {
      return route.fulfill({ json: { fotos: rows[0].fotos, revision: rows[0].revision, version } });
    }
    return route.fulfill({ status: 404, json: { error: 'Ruta sin datos de prueba' } });
  });
  return { catalogReads, delayCatalog: (gate: Promise<void>) => { catalogGate = gate; }, uploads, saves, originalPhoto, uploadedPhoto };
}

test('usa una consulta canónica y muestra el catálogo guardado durante la revalidación', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  const vehicle = page.locator(`a[href="/auto/${vehicleId}"]`).first();
  await page.goto('/');
  await expect(vehicle).toBeVisible();
  expect(fleet.catalogReads).toEqual(['/api/autos']);

  let releaseCatalog = () => {};
  fleet.delayCatalog(new Promise<void>(resolve => { releaseCatalog = resolve; }));
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect.poll(() => fleet.catalogReads).toEqual(['/api/autos', '/api/autos']);
    await expect(vehicle).toBeVisible();
  } finally {
    releaseCatalog();
  }
  await vehicle.click();
  await expect(page).toHaveURL(`/auto/${vehicleId}`);
  await expect(page.getByRole('heading', { name: 'Prueba 1', exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Ford Prueba 1' })).toBeVisible();
});

test('inicia sesión, edita un vehículo con una foto nueva y recibe una confirmación', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await page.goto('/login');
  await page.locator('#username').fill('browser-test');
  await page.locator('#password').fill('browser-fixture-password');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL('/admin');

  await page.goto(`/admin/editar/${vehicleId}`);
  await page.getByRole('textbox', { name: /Modelo y Versión/ }).fill('Prueba editada');
  await page.locator('#car-photos-upload-input').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: fixturePhoto });
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Cambios guardados correctamente')).toBeVisible();
  expect(fleet.uploads).toEqual([expect.objectContaining({ autoId: vehicleId, dataUrl: expect.stringMatching(/^data:image\//) })]);
  expect(fleet.saves).toEqual([expect.objectContaining({ modelo: 'Prueba editada', fotos: [fleet.originalPhoto, fleet.uploadedPhoto] })]);
});

test('detiene el dictado antes de que se conceda el permiso del micrófono', async ({ page, baseURL }) => {
  await mockFleet(page, String(baseURL));
  await page.addInitScript(() => {
    const audio = { permissionRequested: false, streamReleased: false, recognitionStarted: false, grant: () => {} };
    Object.defineProperty(window, 'fixtureVoice', { value: audio });
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: () => new Promise(resolve => {
      audio.permissionRequested = true;
      audio.grant = () => resolve({ getTracks: () => [{ stop: () => { audio.streamReleased = true; } }] });
    }) });
    Object.defineProperty(window, 'SpeechRecognition', { value: class {
      start() { audio.recognitionStarted = true; }
    } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Buscar por voz' }).click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'fixtureVoice').permissionRequested)).toBe(true);
  await page.getByRole('button', { name: 'Detener dictado por voz' }).click();
  await page.evaluate(() => Reflect.get(window, 'fixtureVoice').grant());
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'fixtureVoice').streamReleased)).toBe(true);
  expect(await page.evaluate(() => Reflect.get(window, 'fixtureVoice').recognitionStarted)).toBe(false);
  await expect(page.getByRole('button', { name: 'Buscar por voz' })).toBeVisible();
});
