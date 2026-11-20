import { expect, test, type Page } from '@playwright/test';
import { defaultAiPolicy } from '../../shared/aiPolicy';
import type { PolicyRevision } from '../../shared/aiPolicy';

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
  const inventoryReads: string[] = [];
  const uploads: unknown[] = [];
  const saves: unknown[] = [];
  const crops: unknown[] = [];
  let catalogGate: Promise<void> | undefined;
  let uploadGate: Promise<void> | undefined;
  let saveGate: Promise<void> | undefined;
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
      if (isAdmin && url.searchParams.get('view') === 'overview') {
        return route.fulfill({ json: { total: rows.length, published: rows.length, sold: 0, trash: 0,
          owners: { Miguel: rows.length - 1, 'Sin asignar': 1 } } });
      }
      return route.fulfill({ json: { usd_to_ars_rate: '1500', catalog_version: version } });
    }
    if (url.pathname === '/api/autos') {
      if (!isAdmin) {
        catalogReads.push(url.pathname + url.search);
        await catalogGate;
      } else inventoryReads.push(url.pathname + url.search);
      return route.fulfill({ json: {
        data: isAdmin ? rows.map((row, index) => ({ ...row, propietario: index === 0 ? null : 'Miguel' })) : rows.slice(0, 12),
        catalogData: rows, total: rows.length, version, exchangeRate: 1500,
      } });
    }
    if (url.pathname === '/api/upload' && request.method() === 'POST' && isAdmin) {
      uploads.push(request.postDataJSON());
      await uploadGate;
      return route.fulfill({ json: { ok: true, url: uploadedPhoto } });
    }
    if (url.pathname === '/api/upload' && request.method() === 'DELETE' && isAdmin) {
      return route.fulfill({ json: { ok: true } });
    }
    if (url.pathname === `/api/autos/${vehicleId}`) {
      if (request.method() === 'POST' && isAdmin && url.searchParams.get('action') === 'update-photo') {
        crops.push(request.postDataJSON());
        await saveGate;
        return route.fulfill({ status: 409, json: { error: 'La foto cambió. Volvé a abrir la galería.' } });
      }
      if (request.method() === 'PUT' && isAdmin) {
        const payload = request.postDataJSON();
        saves.push(payload);
        await saveGate;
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
  return {
    catalogReads, inventoryReads, delayCatalog: (gate: Promise<void>) => { catalogGate = gate; },
    delayUpload: (gate: Promise<void>) => { uploadGate = gate; },
    delaySave: (gate: Promise<void>) => { saveGate = gate; },
    uploads, saves, crops, originalPhoto, uploadedPhoto,
  };
}

async function login(page: Page) {
  await page.goto('/login');
  await page.locator('#username').fill('browser-test');
  await page.locator('#password').fill('browser-fixture-password');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL('/admin');
}

test('permite cambiar un perfil, probarlo y restaurarlo desde CentroAI en móvil', async ({ page, baseURL }) => {
  await mockFleet(page, String(baseURL));
  await page.setViewportSize({ width: 320, height: 760 });
  let saved: PolicyRevision = { revision: 0, policy: defaultAiPolicy, canRestore: false };
  let rejectNextSave = true;
  await page.route('**/api/config*', async route => {
    const request = route.request();
    const view = new URL(request.url()).searchParams.get('view');
    if (request.method() === 'POST') {
      expect(request.headers().authorization).toBe(`Bearer ${adminToken}`);
      const body = request.postDataJSON();
      expect(body.revision).toBe(saved.revision);
      if (body.action === 'save-ai-policy') {
        expect(body.policy.profiles.powerful.id).toBe('gemini-3.8-flash');
        expect(body.policy.routes.parse[0]).toBe('powerful');
        if (rejectNextSave) {
          rejectNextSave = false;
          return route.fulfill({ status: 429, json: { error: 'El proveedor limitó las solicitudes. Reintentá.' } });
        }
        saved = { revision: 1, policy: body.policy, canRestore: true };
      } else if (body.action === 'restore-ai-policy') {
        saved = { revision: 2, policy: defaultAiPolicy, canRestore: true };
      }
      return route.fulfill({ json: saved });
    }
    if (view === 'ai-policy') return route.fulfill({ json: saved });
    if (view === 'ai-report') return route.fulfill({ body: 'null', contentType: 'application/json' });
    if (view === 'ai-models') return route.fulfill({ json: [{ provider: 'google', checkedAt: '2026-11-19T12:00:00Z',
      unavailable: false, models: [{ provider: 'google', id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash',
        capabilities: ['audio', 'stream', 'json', 'image'] }] }] });
    return route.fallback();
  });
  await login(page);
  await page.goto('/admin/asesor');
  await page.getByRole('button', { name: 'Modelos y consumo' }).click();
  await page.getByText('Editar perfiles de modelos', { exact: true }).click();
  await page.getByRole('button', { name: 'Actualizar modelos' }).click();
  const profile = page.getByRole('combobox', { name: 'Potente', exact: true });
  await profile.selectOption('google:gemini-3.8-flash');
  await page.getByText('Edición escrita de autos', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Edición escrita de autos · Principal' }).selectOption('powerful');
  await expect(page.getByText(/Funciones afectadas/)).toBeVisible();
  await page.getByRole('button', { name: 'Probar y activar' }).click();
  await expect(page.getByRole('alert')).toContainText('El proveedor limitó las solicitudes.');
  await expect(profile).toHaveValue('google:gemini-3.8-flash');
  await page.getByRole('button', { name: 'Probar y activar' }).click();
  await expect(page.getByText('Configuración de modelos activada.')).toBeVisible();
  await page.getByRole('button', { name: 'Restaurar versión anterior' }).click();
  await expect(profile).toHaveValue('google:gemini-3.6-flash');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('usa una consulta canónica y muestra el catálogo guardado durante la revalidación', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  const catalog = page.locator('#catalogo');
  const vehicle = catalog.locator(`a[href="/auto/${vehicleId}"]`).first();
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
  const search = page.getByRole('textbox', { name: 'Buscar vehículos' });
  await search.fill('Prueba 1');
  await search.press('Enter');
  await expect(vehicle).toBeVisible();
  await expect(catalog.locator('a[href="/auto/10000000-0000-4000-8000-000000000002"]')).toHaveCount(0);
  expect(fleet.catalogReads).toEqual(['/api/autos', '/api/autos']);
  await vehicle.click();
  await expect(page).toHaveURL(`/auto/${vehicleId}`);
  await expect(page.getByRole('heading', { name: 'Prueba 1', exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Ford Prueba 1' })).toBeVisible();
});

test('abre y vuelve a abrir la asignación de propietarios con una sola lectura privada', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  const prefetch = page.waitForResponse(response => response.url().includes('inventory=all') && response.ok());
  await login(page);
  await prefetch;
  const open = page.getByRole('button', { name: 'Asignar propietarios' });
  const dialog = page.getByRole('dialog', { name: 'Asignar propietarios' });
  for (let attempt = 0; attempt < 2; attempt++) {
    await open.click();
    await expect(dialog.getByRole('heading', { name: 'Ford Prueba 1' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cerrar asignación' }).click();
  }
  expect(fleet.inventoryReads).toEqual(['/api/autos?sortBy=price_desc&pageSize=100&photos=all&inventory=all']);
});

test('inicia sesión, edita un vehículo con una foto nueva y recibe una confirmación', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await login(page);

  await page.goto(`/admin/editar/${vehicleId}`);
  await page.getByRole('textbox', { name: /Modelo y Versión/ }).fill('Prueba editada');
  await page.locator('#car-photos-upload-input').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: fixturePhoto });
  let finishUpload = () => {};
  let finishSave = () => {};
  fleet.delayUpload(new Promise<void>(resolve => { finishUpload = resolve; }));
  fleet.delaySave(new Promise<void>(resolve => { finishSave = resolve; }));
  try {
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByText('Subiendo fotos (0/1)')).toBeVisible();
    await expect.poll(() => fleet.uploads.length).toBe(1);
    expect(fleet.saves).toEqual([]);
    finishUpload();
    await expect(page.getByText('Guardando vehículo…')).toBeVisible();
    await expect.poll(() => fleet.saves.length).toBe(1);
    await expect(page.getByText('Cambios guardados correctamente')).toHaveCount(0);
    finishSave();
    await expect(page.getByText('Cambios guardados correctamente')).toBeVisible();
  } finally {
    finishUpload();
    finishSave();
  }
  expect(fleet.uploads).toEqual([expect.objectContaining({ autoId: vehicleId, dataUrl: expect.stringMatching(/^data:image\//) })]);
  expect(fleet.saves).toEqual([expect.objectContaining({ modelo: 'Prueba editada', fotos: [fleet.originalPhoto, fleet.uploadedPhoto] })]);
});

test('aplica el recorte en segundo plano y muestra el conflicto sin cerrar el editor', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await login(page);
  await page.goto('/admin/vehiculos');
  const filter = page.getByRole('textbox', { name: 'Buscar autos' });
  await expect(filter).toBeVisible();
  const readsBeforeFilter = fleet.inventoryReads.length;
  await filter.fill('Prueba 1 1000');
  await filter.press('Enter');
  await page.getByRole('button', { name: 'Ver fotos de Ford Prueba 1', exact: true }).click();
  expect(fleet.inventoryReads).toHaveLength(readsBeforeFilter);
  await page.getByRole('button', { name: 'Recortar imagen' }).click();
  const editor = page.getByRole('dialog', { name: 'Recortar imagen' });
  await editor.getByRole('button', { name: '4:3' }).click();
  let finish = () => {};
  fleet.delaySave(new Promise<void>(resolve => { finish = resolve; }));
  try {
    await editor.getByRole('button', { name: 'Aplicar' }).click();
    await expect(editor.getByRole('status')).toHaveText('Aplicando recorte…');
    await expect.poll(() => fleet.crops.length).toBe(1);
    expect(fleet.crops[0]).toEqual({ index: 0, originalUrl: fleet.originalPhoto, url: fleet.uploadedPhoto });
  } finally {
    finish();
  }
  await expect(editor.getByRole('alert')).toHaveText('La foto cambió. Volvé a abrir la galería.');
  await expect(editor.getByRole('button', { name: 'Aplicar' })).toBeEnabled();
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
