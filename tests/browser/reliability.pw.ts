import { expect, test, type Page } from '@playwright/test';
import { defaultAiPolicy } from '../../shared/aiPolicy';
import type { PolicyRevision } from '../../shared/aiPolicy';

test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } });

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
  const overviewReads: string[] = [];
  const uploads: unknown[] = [];
  const saves: unknown[] = [];
  const editRevisions: (string | undefined)[] = [];
  const detailReads: string[] = [];
  const crops: unknown[] = [];
  const creations: unknown[] = [];
  let catalogGate: Promise<void> | undefined;
  let inventoryGate: Promise<void> | undefined;
  let uploadGate: Promise<void> | undefined;
  let saveGate: Promise<void> | undefined;
  let saveError: string | undefined;
  let confirmCrop = false;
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
        overviewReads.push(url.search);
        return route.fulfill({ json: { total: rows.length, published: rows.length, sold: 0, trash: 0,
          owners: { Miguel: rows.length - 1, 'Sin asignar': 1 } } });
      }
      return route.fulfill({ json: { usd_to_ars_rate: '1500', catalog_version: version } });
    }
    if (url.pathname === '/api/autos' && request.method() === 'POST' && isAdmin) {
      creations.push(request.postDataJSON());
      await saveGate;
      version = '2';
      return route.fulfill({ status: 201, json: { ok: true, id: '10000000-0000-4000-8000-000000000099', version } });
    }
    if (url.pathname === '/api/autos') {
      if (!isAdmin) {
        catalogReads.push(url.pathname + url.search);
        await catalogGate;
      } else {
        inventoryReads.push(url.pathname + url.search);
        await inventoryGate;
      }
      return route.fulfill({ json: {
        data: isAdmin ? rows.map((row, index) => ({
          ...row, fotos_historial: {}, propietario: index === 0 ? null : 'Miguel', propietario_entidad: null,
        })) : rows.slice(0, 12),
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
        if (!confirmCrop) return route.fulfill({ status: 409, json: { error: 'La foto cambió. Volvé a abrir la galería.' } });
        version = '2';
        rows[0] = { ...rows[0], fotos: [uploadedPhoto], revision: version };
        return route.fulfill({ json: { ok: true, fotos: rows[0].fotos, version } });
      }
      if (request.method() === 'PUT' && isAdmin) {
        const payload = request.postDataJSON();
        saves.push(payload);
        editRevisions.push(request.headers()['x-vehicle-revision']);
        await saveGate;
        if (saveError) return route.fulfill({ status: 409, json: { error: saveError } });
        version = '2';
        rows[0] = { ...rows[0], modelo: payload.modelo, fotos: payload.fotos, revision: version };
        return route.fulfill({ json: { ok: true, version, cleanupPending: false } });
      }
      if (request.method() === 'GET') {
        if (isAdmin) detailReads.push(url.pathname);
        return route.fulfill({ json: rows[0] });
      }
    }
    if (url.pathname === `/api/autos/${vehicleId}/fotos`) {
      return route.fulfill({ json: { fotos: rows[0].fotos, revision: rows[0].revision, version } });
    }
    return route.fulfill({ status: 404, json: { error: 'Ruta sin datos de prueba' } });
  });
  return {
    catalogReads, inventoryReads, overviewReads, delayCatalog: (gate: Promise<void>) => { catalogGate = gate; },
    delayInventory: (gate: Promise<void>) => { inventoryGate = gate; },
    delayUpload: (gate: Promise<void>) => { uploadGate = gate; },
    delaySave: (gate: Promise<void>) => { saveGate = gate; },
    rejectSave: (message: string) => { saveError = message; },
    confirmCrops: () => { confirmCrop = true; },
    uploads, saves, crops, creations, editRevisions, detailReads, originalPhoto, uploadedPhoto,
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
  expect(fleet.overviewReads).toEqual([]);
});

test('usa la última lectura privada al volver al admin y abre propietarios durante una revalidación lenta', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await login(page);
  const openOwners = page.getByRole('button', { name: 'Asignar propietarios' });
  await expect(openOwners).toBeVisible();
  const returnTime = new Date(Date.now() + 6 * 60_000);
  let finish = () => {};
  fleet.delayInventory(new Promise<void>(resolve => { finish = resolve; }));
  try {
    await page.clock.setFixedTime(returnTime);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect.poll(() => fleet.inventoryReads.length).toBe(2);
    await openOwners.click();
    const dialog = page.getByRole('dialog', { name: 'Asignar propietarios' });
    await expect(dialog.getByRole('heading', { name: 'Ford Prueba 1' })).toBeVisible();
    await expect(dialog.getByText('Actualizando pendientes…')).toBeVisible();
    await dialog.getByRole('radio', { name: 'Miguel', exact: true }).check();
    await expect(dialog.getByRole('button', { name: 'Guardar y finalizar' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Cerrar asignación' }).click();
    await page.getByRole('button', { name: 'Ir a autos', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Buscar autos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver fotos de Ford Prueba 24', exact: true })).toBeVisible();
    expect(fleet.inventoryReads).toHaveLength(2);
    expect(fleet.overviewReads).toHaveLength(0);
  } finally {
    finish();
  }
});

test('abre el carrusel con el inventario retenido y comparte la actualización en curso', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await login(page);
  const carousel = page.getByRole('button', { name: /Carrusel de portada/ });
  await expect(page.getByRole('button', { name: 'Asignar propietarios' })).toBeVisible();
  let finish = () => {};
  fleet.delayInventory(new Promise<void>(resolve => { finish = resolve; }));
  try {
    await page.clock.setFixedTime(new Date(Date.now() + 6 * 60_000));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect.poll(() => fleet.inventoryReads.length).toBe(2);
    await carousel.click();
    await expect(page).toHaveURL('/admin/carrusel');
    await expect(page.getByRole('checkbox', { name: /Ford Prueba 1 \(2022\)/ })).toBeVisible();
    expect(fleet.inventoryReads).toHaveLength(2);
  } finally {
    finish();
  }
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

test('permite editar con la revisión del inventario mientras se comparte una lectura lenta', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await login(page);
  await page.getByRole('button', { name: 'Ir a autos', exact: true }).click();
  const filter = page.getByRole('textbox', { name: 'Buscar autos' });
  await filter.fill('Prueba 1 1000');
  await filter.press('Enter');
  const edit = page.getByRole('button', { name: 'Editar', exact: true });
  await expect(edit).toHaveCount(1);
  let finish = () => {};
  fleet.delayInventory(new Promise<void>(resolve => { finish = resolve; }));
  try {
    await page.clock.setFixedTime(new Date(Date.now() + 6 * 60_000));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect.poll(() => fleet.inventoryReads.length).toBe(2);
    await edit.click();
    await expect(page.getByText('Actualizando datos del vehículo…')).toBeVisible();
    await page.getByRole('textbox', { name: /Modelo y Versión/ }).fill('Edición sin esperar');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect.poll(() => fleet.editRevisions).toEqual(['1']);
    await expect(page.getByText('Cambios guardados correctamente')).toBeVisible();
    expect(fleet.detailReads).toEqual([]);
  } finally {
    finish();
  }
});

test('muestra el recorte pendiente en la galería y restaura la foto si el servidor rechaza el cambio', async ({ page, baseURL }) => {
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
    await expect(editor).toBeHidden();
    const gallery = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
    await expect(gallery.getByText(/Guardando recorte/)).toBeVisible();
    await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', /^blob:/);
    await expect(gallery.getByRole('button', { name: 'Cerrar galería' })).toBeEnabled();
    await expect.poll(() => fleet.crops.length).toBe(1);
    expect(fleet.crops[0]).toEqual({ index: 0, originalUrl: fleet.originalPhoto, url: fleet.uploadedPhoto });
  } finally {
    finish();
  }
  const gallery = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
  await expect(gallery.getByRole('alert')).toHaveText('La foto cambió. Volvé a abrir la galería.');
  await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', fleet.originalPhoto);
  await expect(gallery.getByRole('button', { name: 'Recortar imagen' })).toBeEnabled();
});

test('muestra el recorte confirmado si la galería se reabre durante el guardado', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await login(page);
  await page.getByRole('button', { name: 'Ir a autos', exact: true }).click();
  const filter = page.getByRole('textbox', { name: 'Buscar autos' });
  await filter.fill('Prueba 1 1000');
  await filter.press('Enter');
  const openGallery = page.getByRole('button', { name: 'Ver fotos de Ford Prueba 1', exact: true });
  const gallery = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
  await openGallery.click();
  await gallery.getByRole('button', { name: 'Recortar imagen' }).click();
  const editor = page.getByRole('dialog', { name: 'Recortar imagen' });
  await editor.getByRole('button', { name: '4:3' }).click();
  let finishSave = () => {};
  let finishList = () => {};
  fleet.confirmCrops();
  fleet.delaySave(new Promise<void>(resolve => { finishSave = resolve; }));
  fleet.delayInventory(new Promise<void>(resolve => { finishList = resolve; }));
  try {
    await editor.getByRole('button', { name: 'Aplicar' }).click();
    await expect(gallery.getByText(/Guardando recorte/)).toBeVisible();
    await gallery.getByRole('button', { name: 'Cerrar galería' }).click();
    await openGallery.click();
    await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', /^blob:/);
    finishSave();
    await expect(page.getByText('Recorte guardado correctamente')).toBeVisible();
    await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', fleet.uploadedPhoto);
  } finally {
    finishSave();
    finishList();
  }
});

test('permite salir de la edición durante el guardado y recuperar el borrador si falla', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await login(page);
  await page.goto(`/admin/editar/${vehicleId}`);
  const model = page.getByRole('textbox', { name: /Modelo y Versión/ });
  await model.fill('Borrador pendiente');
  await page.locator('#car-photos-upload-input').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: fixturePhoto });
  fleet.rejectSave('La ficha cambió en otra sesión.');
  let finish = () => {};
  fleet.delaySave(new Promise<void>(resolve => { finish = resolve; }));
  try {
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect.poll(() => fleet.saves.length).toBe(1);
    await expect(page.getByText('Guardando vehículo…')).toBeVisible();
    await page.getByRole('button', { name: 'Volver al panel' }).click();
    await expect(page).toHaveURL('/admin/vehiculos');
    await expect(page.getByRole('textbox', { name: 'Buscar autos' })).toBeEnabled();
    await expect(page.getByText('Cambios guardados correctamente')).toHaveCount(0);
  } finally {
    finish();
  }
  await expect(page.getByText('La ficha cambió en otra sesión.')).toBeVisible();
  await page.getByRole('button', { name: 'Ver borrador' }).click();
  await expect(page).toHaveURL(`/admin/editar/${vehicleId}`);
  await expect(model).toHaveValue('Borrador pendiente');
  await expect(page.locator('img[src^="blob:"]').first()).toBeAttached();
});

test('publica un vehículo mientras el usuario vuelve al inicio', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await login(page);
  await page.getByRole('navigation', { name: 'Navegación móvil' }).getByRole('button', { name: 'Publicar vehículo', exact: true }).click();
  await page.getByRole('textbox', { name: /Marca/ }).fill('Ford');
  await page.getByRole('textbox', { name: /Modelo y Versión/ }).fill('Alta en segundo plano');
  await page.getByRole('spinbutton', { name: /Año/ }).fill('2023');
  await page.getByRole('spinbutton', { name: /Kilómetros/ }).fill('12000');
  await page.getByRole('spinbutton', { name: /Precio \(USD\)/ }).fill('20000');
  await page.locator('#car-photos-upload-input').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: fixturePhoto });
  let finish = () => {};
  fleet.delaySave(new Promise<void>(resolve => { finish = resolve; }));
  try {
    await page.locator('form').getByRole('button', { name: 'Publicar vehículo', exact: true }).click();
    await expect.poll(() => fleet.creations.length).toBe(1);
    await page.getByRole('button', { name: 'Volver al inicio' }).click();
    await expect(page).toHaveURL('/admin');
    await expect(page.getByText('Auto cargado correctamente')).toHaveCount(0);
  } finally {
    finish();
  }
  await expect(page.getByText('Auto cargado correctamente')).toBeVisible();
  expect(fleet.creations[0]).toMatchObject({ marca: 'Ford', modelo: 'Alta en segundo plano', fotos: [fleet.uploadedPhoto] });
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

test.describe('dictado con MediaRecorder en el navegador', () => {
  test.use({ permissions: ['microphone'] });

  async function installSpeech(page: Page, native: boolean, text = 'Ford Ranger') {
    await page.addInitScript(({ native: hasNative, text }) => {
      Object.defineProperty(window, 'webkitSpeechRecognition', { configurable: true, value: undefined });
      class SpeechFixture {
        onresult?: (event: object) => void;
        timer?: number;
        start() {
          this.timer = window.setTimeout(() => this.onresult?.({ results: [
            { 0: { transcript: text }, isFinal: false, length: 1 },
          ] }), 550);
        }
        stop() { window.clearTimeout(this.timer); }
        abort() { this.stop(); }
      }
      Object.defineProperty(window, 'SpeechRecognition', { configurable: true, value: hasNative ? SpeechFixture : undefined });
      const original = MediaRecorder.prototype.start;
      let bytes = 0;
      MediaRecorder.prototype.start = function (timeslice?: number) {
        this.addEventListener('dataavailable', event => { bytes += event.data.size; });
        return original.call(this, timeslice);
      };
      Object.defineProperty(window, 'voiceFixtureBytes', { get: () => bytes });
    }, { native, text });
  }

  for (const native of [true, false]) {
    test(navigatorLabel(native), async ({ page, baseURL }) => {
      await mockFleet(page, String(baseURL));
      await installSpeech(page, native);
      const transcripts: string[] = [];
      await page.route('**/api/transcribe*', async route => {
        const req = route.request();
        const preview = new URL(req.url()).searchParams.has('preview');
        expect(req.headers().authorization).toBe(`Bearer ${adminToken}`);
        expect(req.postDataJSON()).toMatchObject({ mimeType: preview ? 'audio/wav' : 'audio/webm', context: 'admin', vocabulary: 'Ford Prueba 1' });
        expect(req.postDataJSON().audio.length).toBeGreaterThan(2000);
        if (preview) {
          const audio = Buffer.from(req.postDataJSON().audio, 'base64');
          expect(audio.toString('ascii', 0, 4)).toBe('RIFF');
          expect(audio.readUInt32LE(40)).toBe(audio.length - 44);
          expect(audio.some((byte, offset) => offset >= 44 && byte !== 0)).toBe(true);
        }
        transcripts.push(preview ? 'preview' : 'final');
        if (preview && transcripts.length === 1) return route.fulfill({ json: { text: 'Gracias por ver el video. ' } });
        return route.fulfill({ json: { text: preview ? 'Ford Ranger' : 'Ford Ranger 2023' } });
      });
      await page.route('**/api/parse-car', async route => {
        expect(route.request().postDataJSON()).toMatchObject({ inputMode: 'voice', text: 'Ford Ranger 2023', alternateText: 'Ford Ranger' });
        return route.fulfill({ json: { result: { marca: 'Ford', modelo: 'Ranger', anio: 2023, respuestaAsistente: 'Listo.' } } });
      });
      await login(page);
      await page.goto(`/admin/editar/${vehicleId}`);
      await page.getByRole('button', { name: 'Editar con voz' }).click();
      const voice = page.getByRole('region', { name: 'Dictado del vehículo' });
      if (!native) {
        await expect.poll(() => transcripts.length).toBe(1);
        await expect(voice.getByText(/Gracias por ver/)).toHaveCount(0);
      }
      await expect(voice.getByText('Ford Ranger', { exact: true })).toBeVisible({ timeout: 15_000 });
      await expect(voice.getByText('Transcripción en vivo', { exact: true })).toBeVisible();
      expect(transcripts).toEqual(native ? [] : ['preview', 'preview']);
      await page.waitForFunction(() => Number(Reflect.get(window, 'voiceFixtureBytes')) > 2000);
      await voice.getByRole('button', { name: 'Cargar', exact: true }).click();
      await expect(page.getByRole('textbox', { name: /Modelo y Versión/ })).toHaveValue('Ranger');
      expect(transcripts).toEqual(native ? ['final'] : ['preview', 'preview', 'final']);
    });
  }

  test('el dictado largo ocupa varios renglones en 320 px y queda visible mientras se revisa el audio', async ({ page, baseURL }) => {
    await mockFleet(page, String(baseURL));
    await page.setViewportSize({ width: 320, height: 760 });
    const spoken = 'Ford Ranger XLT año dos mil veintitrés con cuarenta y cinco mil kilómetros caja automática y color gris. No, no es blanca. El precio es veintiocho mil quinientos dólares.';
    await installSpeech(page, true, spoken);
    let finish = () => {};
    const finishing = new Promise<void>(resolve => { finish = resolve; });
    await page.route('**/api/transcribe*', async route => {
      if (!new URL(route.request().url()).searchParams.has('preview')) await finishing;
      return route.fulfill({ json: { text: spoken } });
    });
    await page.route('**/api/parse-car', route => route.fulfill({ json: { result: { respuestaAsistente: 'Listo.' } } }));
    await login(page);
    await page.goto(`/admin/editar/${vehicleId}`);
    await page.getByRole('button', { name: 'Editar con voz' }).click();
    const voice = page.getByRole('region', { name: 'Dictado del vehículo' });
    const paragraph = voice.getByText(spoken, { exact: true });
    await expect(paragraph).toBeVisible();
    const layout = await paragraph.evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const transcript = element.parentElement!;
      return { lines: range.getClientRects().length, overflow: transcript.scrollWidth - transcript.clientWidth, left: transcript.scrollLeft };
    });
    expect(layout.lines).toBeGreaterThan(1);
    expect(layout).toMatchObject({ overflow: 0, left: 0 });
    await page.waitForFunction(() => Number(Reflect.get(window, 'voiceFixtureBytes')) > 2000);
    try {
      await voice.getByRole('button', { name: 'Cargar', exact: true }).click();
      await expect(voice.getByText('Transcribiendo audio…')).toBeVisible();
      await expect(paragraph).toBeVisible();
    } finally {
      finish();
    }
    await expect(page.getByText('Listo.', { exact: true })).toBeVisible();
  });

  test('usa la transcripción final de respaldo para filtrar el catálogo', async ({ page, baseURL }) => {
    await mockFleet(page, String(baseURL));
    await installSpeech(page, false);
    let transcriptions = 0;
    await page.route('**/api/transcribe', async route => {
      transcriptions++;
      expect(route.request().headers().authorization).toBeUndefined();
      return route.fulfill({ json: { text: 'Ford Prueba 24' } });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Buscar por voz' }).click();
    await page.waitForFunction(() => Number(Reflect.get(window, 'voiceFixtureBytes')) > 2000);
    await page.getByRole('button', { name: 'Detener dictado por voz' }).click();
    await expect(page.getByRole('textbox', { name: 'Buscar vehículos' })).toHaveValue('Ford Prueba 24');
    await expect(page.getByRole('region', { name: 'Resultados para "Ford Prueba 24"' })
      .getByRole('link', { name: 'Ver detalle de Ford Prueba 24', exact: true })).toBeVisible();
    await expect(page.locator(`#catalogo a[href="/auto/${vehicleId}"]`)).toHaveCount(0);
    expect(transcriptions).toBe(1);
  });
});

function navigatorLabel(native: boolean) {
  return native ? 'muestra palabras desde Web Speech mientras se dicta y aplica el texto final'
    : 'muestra una vista previa por IA cuando Web Speech no está disponible y aplica el texto final';
}
