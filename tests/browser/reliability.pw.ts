import { expect, test, type Page } from '@playwright/test';
import { defaultAiPolicy } from '../../shared/aiPolicy';
import type { PolicyRevision } from '../../shared/aiPolicy';
import { PHOTO_BINARY_CONTENT_TYPE, photoUploadHeaders } from '../../shared/photoUploadTransport';

test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } });

const fixturePhoto = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j/90AAAAASUVORK5CYII=', 'base64');
const adminToken = 'isolated-browser-session';
const vehicleId = '10000000-0000-4000-8000-000000000001';

function deferredGate() {
  let resolve = () => {};
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

async function mockFleet(page: Pick<Page, 'route'>, origin: string, count = 24) {
  const originalPhoto = `${origin}/fixtures/original.png`;
  const uploadedPhoto = `${origin}/fixtures/uploaded.png`;
  const alternatePhoto = `${origin}/fixtures/alternate.png`;
  const rows = Array.from({ length: count }, (_, index) => ({
    id: `10000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    marca: 'Ford', modelo: `Prueba ${index + 1}`, anio: 2022, estado: 'Usado', tipo_vehiculo: 'auto',
    sold_at: null as string | null, kilometros: 1000 + index, precio: 28500 - index * 100, fotos: [originalPhoto], fotos_total: 1, revision: '1',
  }));
  let version = '1';
  const catalogReads: string[] = [];
  const inventoryReads: string[] = [];
  const overviewReads: string[] = [];
  const ownerQueueReads: string[] = [];
  const uploads: unknown[] = [];
  const saves: unknown[] = [];
  const editRevisions: (string | undefined)[] = [];
  const detailReads: string[] = [];
  const crops: unknown[] = [];
  const cropOperations: string[] = [];
  const sales: string[] = [];
  const rates: number[] = [];
  let rate = 1500;
  let rateRevision = '0';
  const confirmedCrops = new Map<string, { fotos: string[]; version: string }>();
  const creations: unknown[] = [];
  let catalogGate: Promise<void> | undefined;
  let inventoryGate: Promise<void> | undefined;
  let incompleteInventory = false;
  let uploadGate: Promise<void> | undefined;
  let saveGate: Promise<void> | undefined;
  let saveError: string | undefined;
  let confirmCrop = false;
  let galleryPhotos: string[] | undefined;
  let retainedCatalog: typeof rows | undefined;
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
      if (isAdmin && request.method() === 'PUT') {
        const { valor } = request.postDataJSON();
        rates.push(valor);
        await saveGate;
        rate = valor;
        rateRevision = String(Number(rateRevision) + 1);
        version = String(Number(version) + 1);
        return route.fulfill({ json: { ok: true, value: rate, revision: rateRevision, version } });
      }
      if (isAdmin && url.searchParams.get('view') === 'overview') {
        overviewReads.push(url.search);
        return route.fulfill({ json: { total: rows.length, published: rows.length, sold: 0, trash: 0,
          owners: { Miguel: rows.length - 1, 'Sin asignar': 1 } } });
      }
      if (isAdmin && url.searchParams.get('view') === 'exchange-rate') {
        return route.fulfill({ json: { value: String(rate), revision: rateRevision, version } });
      }
      return route.fulfill({ json: { usd_to_ars_rate: String(rate), usd_to_ars_revision: rateRevision, catalog_version: version } });
    }
    if (url.pathname === '/api/autos' && request.method() === 'POST' && isAdmin) {
      creations.push(request.postDataJSON());
      await saveGate;
      version = '2';
      return route.fulfill({ status: 201, json: { ok: true, id: '10000000-0000-4000-8000-000000000099', version } });
    }
    if (url.pathname === '/api/autos' && isAdmin && url.searchParams.get('action') === 'unassigned') {
      ownerQueueReads.push(url.pathname + url.search);
      return route.fulfill({ json: { data: rows.slice(0, 1) } });
    }
    if (url.pathname === '/api/autos') {
      if (!isAdmin) {
        catalogReads.push(url.pathname + url.search);
        await catalogGate;
      } else {
        inventoryReads.push(url.pathname + url.search);
        await inventoryGate;
      }
      const publicRows = retainedCatalog ?? rows;
      return route.fulfill({ json: {
        data: isAdmin ? (incompleteInventory ? rows.slice(0, 1) : rows).map((row, index) => ({
          ...row, fotos_historial: {}, propietario: index === 0 ? null : 'Miguel', propietario_entidad: null,
        })) : publicRows.slice(0, 12),
        catalogData: isAdmin ? rows : publicRows, total: rows.length, version: !isAdmin && retainedCatalog ? '1' : version, exchangeRate: 1500,
      } });
    }
    if (url.pathname === '/api/upload' && request.method() === 'POST' && isAdmin) {
      const headers = request.headers();
      uploads.push(headers['content-type'] === PHOTO_BINARY_CONTENT_TYPE ? {
        autoId: headers[photoUploadHeaders.autoId],
        mimeType: headers[photoUploadHeaders.mimeType],
        fullLength: Number(headers[photoUploadHeaders.fullLength]),
        bytes: request.postDataBuffer()?.length,
      } : request.postDataJSON());
      await uploadGate;
      return route.fulfill({ json: { ok: true, url: uploadedPhoto } });
    }
    if (url.pathname === '/api/upload' && request.method() === 'DELETE' && isAdmin) {
      return route.fulfill({ json: { ok: true } });
    }
    if (url.pathname === `/api/autos/${vehicleId}`) {
      if (request.method() === 'POST' && isAdmin && url.searchParams.get('action') === 'sell') {
        sales.push(request.headers()['x-admin-operation']);
        await saveGate;
        const sold_at = new Date().toISOString();
        version = String(Number(version) + 1);
        rows[0] = { ...rows[0], sold_at, revision: version };
        return route.fulfill({ json: { ok: true, id: vehicleId, sold_at, version } });
      }
      if (request.method() === 'POST' && isAdmin && url.searchParams.get('action') === 'update-photo') {
        const crop = request.postDataJSON();
        const operation = request.headers()['x-admin-operation'];
        crops.push(crop);
        cropOperations.push(operation);
        await saveGate;
        const prior = confirmedCrops.get(operation);
        if (prior) return route.fulfill({ json: { ok: true, ...prior } });
        if (!confirmCrop) return route.fulfill({ status: 409, json: { error: 'La foto cambió. Volvé a abrir la galería.' } });
        version = String(Number(version) + 1);
        const fotos = [...rows[0].fotos];
        fotos[crop.index] = uploadedPhoto;
        rows[0] = { ...rows[0], fotos, revision: version };
        if (operation) confirmedCrops.set(operation, { fotos, version });
        return route.fulfill({ json: { ok: true, fotos, version, editRevision: String(Number(version) - 1) } });
      }
      if (request.method() === 'PUT' && isAdmin) {
        const payload = request.postDataJSON();
        saves.push(payload);
        editRevisions.push(request.headers()['x-vehicle-revision']);
        await saveGate;
        if (saveError) return route.fulfill({ status: 409, json: { error: saveError } });
        version = '2';
        rows[0] = { ...rows[0], modelo: payload.modelo, fotos: payload.fotos, fotos_total: payload.fotos.length, revision: version };
        const catalogEntry = {
          ...rows[0], fotos: rows[0].fotos.slice(0, 3), color: null, combustible: null, transmision: null,
          ubicacion: null, precio_ars: null, descripcion: '',
        };
        return route.fulfill({ json: { ok: true, version, cleanupPending: false, catalogEntry } });
      }
      if (request.method() === 'GET') {
        if (isAdmin) detailReads.push(url.pathname);
        return route.fulfill({ json: { ...rows[0], version,
          ...(isAdmin ? { propietario: null, propietario_entidad: null, fotos_historial: {} } : {}),
        } });
      }
    }
    if (url.pathname === `/api/autos/${vehicleId}/fotos`) {
      return route.fulfill({ json: { fotos: galleryPhotos ?? rows[0].fotos, revision: rows[0].revision, version } });
    }
    return route.fulfill({ status: 404, json: { error: 'Ruta sin datos de prueba' } });
  });
  return {
    catalogReads, inventoryReads, overviewReads, ownerQueueReads, delayCatalog: (gate: Promise<void>) => { catalogGate = gate; },
    delayInventory: (gate: Promise<void>) => { inventoryGate = gate; },
    useIncompleteInventory: () => { incompleteInventory = true; },
    delayUpload: (gate: Promise<void>) => { uploadGate = gate; },
    delaySave: (gate: Promise<void>) => { saveGate = gate; },
    rejectSave: (message: string) => { saveError = message; },
    confirmCrops: () => { confirmCrop = true; },
    keepPublicCatalogStale: () => { retainedCatalog = [...rows]; },
    setCover: (index: number, url: string) => { rows[index].fotos = [url]; },
    setGallery: (photos: string[], complete = false) => {
      galleryPhotos = photos;
      rows[0].fotos = complete ? photos : photos.slice(0, 1);
      rows[0].fotos_total = photos.length;
    },
    addExistingPhoto: () => {
      rows[0].fotos.push(alternatePhoto);
      rows[0].fotos_total = rows[0].fotos.length;
    },
    uploads, saves, crops, cropOperations, sales, rates, creations, editRevisions, detailReads, originalPhoto, uploadedPhoto, alternatePhoto,
  };
}

async function login(page: Page) {
  await page.goto('/login');
  await page.locator('#username').fill('browser-test');
  await page.locator('#password').fill('browser-fixture-password');
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL('/admin');
}

test('inicia las lecturas públicas de la portada antes de que llegue el código principal', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  const gate = deferredGate();
  const configReads: string[] = [];
  const galleryReads: string[] = [];
  page.on('request', request => {
    const { pathname } = new URL(request.url());
    if (pathname === '/api/config') configReads.push(request.url());
    if (pathname.startsWith('/assets/CarLightbox-')) galleryReads.push(request.url());
  });
  await page.route('**/assets/index-*.js', async route => { await gate.promise; await route.continue(); });
  await page.goto('/', { waitUntil: 'commit' });
  try {
    await expect.poll(() => fleet.catalogReads).toEqual(['/api/autos']);
    await expect.poll(() => configReads).toEqual([baseURL + '/api/config']);
  } finally {
    gate.resolve();
  }
  const card = page.getByRole('button', { name: /^Abrir galería de/ }).first();
  await expect(card).toBeVisible();
  expect(fleet.catalogReads).toEqual(['/api/autos']);
  expect(configReads).toEqual([baseURL + '/api/config']);
  expect(galleryReads).toHaveLength(0);
  await card.click();
  await expect(page.getByRole('dialog', { name: /^Galería de/ })).toBeVisible();
});

for (const surface of ['catálogo', 'admin']) {
  test(`limita el paginador a cinco números en ${surface} a 320 px`, async ({ page, baseURL }) => {
    await mockFleet(page, String(baseURL), 84);
    await page.setViewportSize({ width: 320, height: 760 });
    if (surface === 'admin') await login(page);
    await page.goto(surface === 'admin' ? '/admin/vehiculos' : '/?sortBy=price_desc');
    const nav = page.getByRole('navigation', { name: 'Paginación' }).filter({ visible: true }).first();
    const numbers = nav.getByRole('button', { name: /^\d+$/ });
    await expect(numbers).toHaveText(['1', '2', '3', '4', '5']);
    await nav.getByRole('button', { name: 'Última página' }).click();
    await expect(numbers).toHaveText(['3', '4', '5', '6', '7']);
    await nav.getByRole('button', { name: '4', exact: true }).click();
    await expect(numbers).toHaveText(['2', '3', '4', '5', '6']);
    expect(await nav.getByRole('button').evaluateAll(buttons => buttons.every(button => {
      const rect = button.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= window.innerWidth;
    }))).toBe(true);
  });
}

test('oculta la barra pública y permite desplazar el catálogo y la ficha', async ({ page, baseURL }) => {
  await mockFleet(page, String(baseURL));
  await page.goto('/?sortBy=price_desc');
  for (const route of ['catálogo', 'ficha']) {
    if (route === 'ficha') {
      await page.getByRole('link', { name: 'Ver detalle de Ford Prueba 1', exact: true }).click();
      await expect(page.getByRole('link', { name: 'Volver al catálogo' })).toBeVisible();
    }
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth)).toBe('none');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.mouse.wheel(0, 500);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  }
  await login(page);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).scrollbarWidth)).not.toBe('none');
});

test('vuelve a la misma posición del catálogo con el enlace y con Atrás', async ({ page, baseURL }) => {
  await mockFleet(page, String(baseURL));
  await page.goto('/?sortBy=price_desc');
  const link = page.getByRole('link', { name: 'Ver detalle de Ford Prueba 1', exact: true });
  for (const browserBack of [false, true]) {
    await link.scrollIntoViewIfNeeded();
    const top = await page.evaluate(() => window.scrollY);
    expect(top).toBeGreaterThan(0);
    await link.click();
    const back = page.getByRole('link', { name: 'Volver al catálogo' });
    await expect(back).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    if (browserBack) await page.goBack();
    else await back.click();
    await expect(page).toHaveURL('/?sortBy=price_desc');
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeCloseTo(top, 0);
  }
});

test('el doble toque amplía sobre el punto elegido y permite volver al encuadre', async ({ page, baseURL }) => {
  await mockFleet(page, String(baseURL));
  await page.goto('/?sortBy=price_desc');
  await page.getByRole('button', { name: 'Abrir galería de Ford Prueba 1', exact: true }).click();
  const stage = page.locator('[data-gallery-stage]');
  const photo = stage.locator('[data-active-photo]');
  await expect.poll(() => photo.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const matrix = () => photo.evaluate(img => {
    const value = new DOMMatrixReadOnly(getComputedStyle(img.parentElement!).transform);
    return { scale: value.a, x: value.e };
  });
  await stage.dblclick({ position: { x: 85, y: 320 } });
  await expect.poll(async () => (await matrix()).scale).toBeCloseTo(2.2);
  await expect.poll(async () => (await matrix()).x).toBeGreaterThan(0);
  await stage.dblclick({ position: { x: 85, y: 320 } });
  await expect.poll(matrix).toEqual({ scale: 1, x: 0 });
});

test('la ficha móvil descarga las variantes livianas sin anticipar los originales', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const origin = String(baseURL);
  await mockFleet(page, origin);
  const photos = [1, 2, 3].map(index =>
    origin + '/autos/uploads/foto-20000000-0000-4000-8000-00000000000' + index + '-full.webp');
  const requests: string[] = [];
  const homeChunks: string[] = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/assets/Home-')) homeChunks.push(request.url());
  });
  await page.route('**/autos/uploads/*.webp', route => {
    requests.push(route.request().url());
    return route.fulfill({ contentType: 'image/png', body: fixturePhoto });
  });
  await page.route('**/api/autos/' + vehicleId, route => route.fulfill({ json: {
    id: vehicleId, marca: 'Ford', modelo: 'Prueba con variantes', estado: 'Usado',
    fotos: photos, fotos_total: photos.length, version: '1', revision: '1',
  } }));

  await page.goto('/auto/' + vehicleId);
  const mainPhoto = page.getByRole('img', { name: 'Ford Prueba con variantes', exact: true });
  await expect(mainPhoto).toBeVisible();
  await expect.poll(() => mainPhoto.evaluate(image => (image as HTMLImageElement).currentSrc)).toBe(photos[0].replace('-full.', '-thumb.'));
  await expect.poll(() => photos.every(photo => requests.includes(photo.replace('-full.', '-thumb.')))).toBe(true);
  expect(requests.filter(url => url.endsWith('-full.webp'))).toEqual([]);
  expect(homeChunks).toEqual([]);
});

test('el carrusel carga originales y las tarjetas paginadas cargan miniaturas en un celular de alta densidad', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage();
    const fleet = await mockFleet(page, String(baseURL));
    const photoPath = (index: number) => `/autos/uploads/foto-20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
    const thumbnails = new Map(Array.from({ length: 24 }, (_, index) => {
      const source = `${baseURL}${photoPath(index)}`;
      fleet.setCover(index, `${source}-full.webp`);
      return [`Ford Prueba ${index + 1}`, `${source}-thumb.webp`];
    }));
    const releaseCover = deferredGate();
    await page.route('**/autos/uploads/*.webp', async route => {
      if (route.request().url().endsWith('-full.webp')) await releaseCover.promise;
      await route.fulfill({ contentType: 'image/png', body: fixturePhoto });
    });

    try {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      const heroPhoto = page.locator('.swiper-slide-active img');
      await expect(heroPhoto).toBeVisible();
      const heroThumbnail = thumbnails.get(await heroPhoto.getAttribute('alt') ?? '');
      expect(heroThumbnail).toBeDefined();
      await expect(page.locator('.swiper-slide img')).toHaveCount(2);
      releaseCover.resolve();
      await expect.poll(() => heroPhoto.evaluate((image: HTMLImageElement) => image.naturalWidth ? image.currentSrc : '')).toBe(heroThumbnail?.replace('-thumb.', '-full.'));
    } finally {
      releaseCover.resolve();
    }

    const catalog = page.locator('#catalogo');
    const cover = catalog.getByRole('img', { name: /^Ford Prueba/ }).first();
    await expect(cover).toBeVisible();
    const firstPageCover = await cover.getAttribute('alt');
    const farCard = catalog.locator('article').last();
    await expect(farCard.locator('img')).toHaveCount(0);
    await farCard.scrollIntoViewIfNeeded();
    await expect.poll(() => farCard.locator('img').first().evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await catalog.getByRole('button', { name: 'Siguiente', exact: true }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(cover).toBeVisible();
    await expect(cover).not.toHaveAttribute('alt', firstPageCover ?? '');
    const expected = thumbnails.get(await cover.getAttribute('alt') ?? '');
    expect(expected).toBeDefined();
    await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth ? image.currentSrc : '')).toBe(expected);
    expect(fleet.catalogReads).toEqual(['/api/autos']);
  } finally {
    await context.close();
  }
});

test('el visor del catálogo muestra las miniaturas mientras llegan los originales y sólo descarga los originales abiertos', async ({ page, baseURL }) => {
  const origin = String(baseURL);
  const fleet = await mockFleet(page, origin);
  const originals = Array.from({ length: 8 }, (_, index) =>
    `${origin}/autos/uploads/foto-20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}-full.webp`);
  const previews = originals.map(source => source.replace('-full.', '-thumb.'));
  fleet.setGallery(originals);
  const requestedOriginals = new Set<string>();
  let releaseOriginals = () => {};
  const originalGate = new Promise<void>(resolve => { releaseOriginals = resolve; });
  await page.route('**/autos/uploads/*.webp', async route => {
    const source = route.request().url();
    if (originals.includes(source)) {
      requestedOriginals.add(source);
      await originalGate;
    }
    await route.fulfill({ contentType: 'image/png', body: fixturePhoto });
  });

  try {
    await page.goto('/?sortBy=price_desc');
    const card = page.locator('#catalogo').getByRole('button', { name: 'Abrir galería de Ford Prueba 1', exact: true });
    await card.scrollIntoViewIfNeeded();
    await expect.poll(() => card.locator('img').first().evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await card.click();

    const dialog = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
    const active = dialog.locator('[data-active-photo]');
    const visibleSource = () => active.evaluate((image: HTMLImageElement) => image.naturalWidth ? image.currentSrc : '');
    await expect.poll(visibleSource).toBe(previews[0]);
    const strip = dialog.getByRole('img', { name: /^Miniatura / });
    await expect(strip).toHaveCount(previews.length);
    expect(await strip.evaluateAll(images => images.map(image => image.getAttribute('src')))).toEqual(previews);
    await expect.poll(() => strip.first().evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await expect.poll(() => [...requestedOriginals]).toEqual([originals[0]]);

    const stage = await dialog.locator('[data-gallery-stage]').boundingBox();
    if (!stage) throw new Error('No se encontró la zona de deslizamiento');
    const y = stage.y + stage.height / 2;
    await page.mouse.move(stage.x + stage.width * .8, y);
    await page.mouse.down();
    await page.mouse.move(stage.x + stage.width * .2, y, { steps: 5 });
    await page.mouse.up();
    await expect.poll(visibleSource).toBe(previews[1]);
    await expect.poll(() => [...requestedOriginals].sort()).toEqual(originals.slice(0, 2));

    await dialog.getByRole('button', { name: 'Miniatura 5', exact: true }).click();
    await expect.poll(visibleSource).toBe(previews[4]);
    await expect.poll(() => [...requestedOriginals].sort()).toEqual([originals[0], originals[1], originals[4]]);
    releaseOriginals();
    await expect.poll(visibleSource).toBe(originals[4]);
    await expect.poll(() => [...requestedOriginals].sort()).toEqual([originals[0], originals[1], originals[4]]);
    await expect(dialog.getByRole('button', { name: 'Miniatura 5', exact: true })).toHaveAttribute('aria-current', 'true');
    expect(fleet.catalogReads).toEqual(['/api/autos']);
  } finally {
    releaseOriginals();
  }
});

for (const surface of ['catálogo', 'admin']) {
  test(`muestra las miniaturas disponibles en ${surface} aunque otras se demoren`, async ({ page, baseURL }) => {
    const origin = String(baseURL);
    const fleet = await mockFleet(page, origin);
    const photos = Array.from({ length: 8 }, (_, index) =>
      `${origin}/autos/uploads/foto-20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}-full.webp`);
    fleet.setGallery(photos, true);
    const delayed = deferredGate();
    const previewRequested = deferredGate();
    const received = new Set<string>();
    await page.route('**/autos/uploads/*.webp', async route => {
      const url = route.request().url();
      const position = photos.indexOf(url.replace('-thumb.', '-full.'));
      if (url.includes('-thumb.') && position >= 4) {
        previewRequested.resolve();
        await delayed.promise;
      }
      await route.fulfill({ contentType: 'image/png', body: fixturePhoto });
      if (url.includes('-thumb.')) received.add(url);
    });
    try {
      if (surface === 'admin') {
        await login(page);
        await page.goto('/admin/vehiculos?q=Prueba+1+1000', { waitUntil: 'domcontentloaded' });
      } else await page.goto('/?sortBy=price_desc', { waitUntil: 'domcontentloaded' });
      const target = page.getByRole('button', {
        name: `${surface === 'admin' ? 'Ver fotos' : 'Abrir galería'} de Ford Prueba 1`, exact: true,
      });
      await target.click();
      const dialog = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
      await expect(dialog.locator('[data-gallery-stage]')).toBeVisible();
      await previewRequested.promise;
      await expect.poll(() => received.size).toBeGreaterThan(0);
      const thumbs = dialog.getByRole('img', { name: /^Miniatura / });
      await expect.poll(() => thumbs.count()).toBeGreaterThan(0);
      await expect(dialog.getByRole('button', { name: 'Miniatura 8', exact: true })).toBeEnabled();
      delayed.resolve();
      await expect(thumbs).toHaveCount(8);
      expect(await thumbs.evaluateAll(images => images.every(image => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
    } finally { delayed.resolve(); }
  });
}

test('una galería grande permite navegar mientras se demoran fotos posteriores', async ({ page, baseURL }) => {
  const origin = String(baseURL);
  const fleet = await mockFleet(page, origin);
  const photos = Array.from({ length: 25 }, (_, index) =>
    `${origin}/autos/uploads/foto-20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}-full.webp`);
  fleet.setGallery(photos, true);
  const delayed = deferredGate();
  await page.route('**/autos/uploads/*.webp', async route => {
    const position = photos.indexOf(route.request().url().replace('-thumb.', '-full.'));
    if (route.request().url().includes('-thumb.') && position >= 8) await delayed.promise;
    await route.fulfill({ contentType: 'image/png', body: fixturePhoto });
  });
  try {
    await page.goto('/?sortBy=price_desc', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Abrir galería de Ford Prueba 1', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
    await expect(dialog.getByRole('button', { name: 'Miniatura 25', exact: true })).toBeEnabled();
    await expect(dialog.getByRole('img', { name: 'Miniatura 2', exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Miniatura 2', exact: true }).click();
    await expect(dialog.getByText('2 de 25')).toBeVisible();
  } finally { delayed.resolve(); }
});

test('reutiliza las miniaturas preparadas al abrir y reabrir una galería', async ({ page, baseURL }) => {
  const origin = String(baseURL);
  const fleet = await mockFleet(page, origin);
  const photos = Array.from({ length: 6 }, (_, index) =>
    `${origin}/autos/uploads/foto-20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}-full.webp`);
  fleet.setGallery(photos, true);
  const previews = new Set<string>();
  await page.route('**/autos/uploads/*.webp', async route => {
    if (route.request().url().includes('-thumb.')) previews.add(route.request().url());
    await route.fulfill({ contentType: 'image/png', body: fixturePhoto, headers: { 'cache-control': 'public, max-age=31536000, immutable' } });
  });
  await page.goto('/?sortBy=price_desc');
  const target = page.getByRole('button', { name: 'Abrir galería de Ford Prueba 1', exact: true });
  await target.hover();
  await expect.poll(() => previews.size).toBe(photos.length);
  for (let attempt = 0; attempt < 2; attempt++) {
    await target.click();
    const dialog = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
    await expect(dialog.locator('[data-gallery-stage]')).toBeVisible();
    await expect(dialog.getByRole('img', { name: /^Miniatura / })).toHaveCount(photos.length);
    await dialog.getByRole('button', { name: 'Cerrar galería' }).click();
  }
});

test('permite reintentar una miniatura fallida sin bloquear la galería', async ({ page, baseURL }) => {
  const origin = String(baseURL);
  const fleet = await mockFleet(page, origin);
  const photos = Array.from({ length: 6 }, (_, index) =>
    `${origin}/autos/uploads/foto-20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}-full.webp`);
  fleet.setGallery(photos, true);
  const failing = photos[2].replace('-full.', '-thumb.');
  let recovered = false;
  await page.route('**/autos/uploads/*.webp', async route => {
    if (route.request().url() === failing && !recovered) {
      await route.fulfill({ status: 503, body: '' });
    } else await route.fulfill({ contentType: 'image/png', body: fixturePhoto });
  });
  await page.goto('/?sortBy=price_desc');
  await page.getByRole('button', { name: 'Abrir galería de Ford Prueba 1', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
  await expect(dialog.getByRole('img', { name: /^Miniatura / })).toHaveCount(5);
  recovered = true;
  await dialog.getByRole('button', { name: 'Reintentar miniatura 3' }).click();
  await expect(dialog.getByRole('img', { name: /^Miniatura / })).toHaveCount(6);
  await expect(dialog.getByRole('button', { name: 'Miniatura 3' })).toHaveAttribute('aria-current', 'true');
});

test('la apertura táctil mantiene la foto centrada y las miniaturas al pie con las barras del navegador recogidas', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const gallery = deferredGate();
  const openingImage = deferredGate();
  try {
    const page = await context.newPage();
    const fleet = await mockFleet(page, String(baseURL));
    fleet.setGallery([fleet.originalPhoto, fleet.alternatePhoto, fleet.uploadedPhoto]);
    await page.route('**/api/autos/*/fotos', async route => {
      await gallery.promise;
      await route.fallback();
    });
    await page.route(fleet.originalPhoto, async route => {
      await openingImage.promise;
      await route.fallback();
    });
    await page.addInitScript(() => {
      const observer = new MutationObserver(() => {
        const stage = document.querySelector('[data-gallery-stage]');
        const animation = stage?.getAnimations()[0];
        if (animation) {
          animation.pause();
          animation.currentTime = 0;
          observer.disconnect();
        }
      });
      observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    });
    await page.goto('/?sortBy=price_desc', { waitUntil: 'domcontentloaded' });
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setSmallViewportHeightDifferenceOverride', { difference: 120 });
    expect(await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.cssText = 'position:absolute;height:100svh';
      document.body.append(probe);
      const gap = window.visualViewport!.height - probe.offsetHeight;
      probe.remove();
      return gap;
    })).toBe(120);
    await page.getByRole('button', { name: 'Abrir galería de Ford Prueba 1', exact: true }).tap();
    const dialog = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
    const stage = dialog.locator('[data-gallery-stage]');
    const next = dialog.getByRole('button', { name: 'Imagen siguiente' });
    await expect(next).toBeVisible();
    const layout = await next.evaluate(button => {
      const footer = button.parentElement!.getBoundingClientRect();
      const viewer = button.closest('[role="dialog"]')!;
      const stage = viewer.querySelector('[data-gallery-stage]')!.getBoundingClientRect();
      const header = viewer.querySelector('[aria-label="Cerrar galería"]')!.parentElement!.getBoundingClientRect();
      return {
        footerGap: window.visualViewport!.height - footer.bottom,
        stageTop: stage.top,
        headerBottom: header.bottom,
        stageBottom: stage.bottom,
        footerTop: footer.top,
      };
    });
    expect(layout.footerGap).toBeCloseTo(0);
    expect(layout.stageTop).toBeCloseTo(layout.headerBottom);
    expect(layout.stageBottom).toBeCloseTo(layout.footerTop);
    await expect(stage).toHaveCSS('animation-name', 'none');
    openingImage.resolve();
    await expect(stage).toHaveCSS('animation-name', 'gallery-photo-entrance');
    const frames = await stage.evaluate(element => {
      const animation = element.getAnimations()[0];
      if (!animation) throw new Error('No se encontró la transición de apertura');
      const duration = animation.effect?.getComputedTiming().duration;
      const first = element.getBoundingClientRect().toJSON();
      animation.finish();
      return { first, last: element.getBoundingClientRect().toJSON(), duration };
    });
    expect(frames.first).toEqual(frames.last);
    expect(frames.duration).toBeLessThanOrEqual(100);
    await expect(next).toBeDisabled();
    gallery.resolve();
    await expect(next).toBeEnabled();
    await expect.poll(() => stage.evaluate(element => element.getBoundingClientRect().toJSON())).toEqual(frames.last);
  } finally {
    openingImage.resolve();
    gallery.resolve();
    await context.close();
  }
});

test('responde a deslizamientos seguidos, pellizco y doble toque en móvil', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  try {
    const page = await context.newPage();
    const fleet = await mockFleet(page, String(baseURL));
    fleet.setGallery([fleet.originalPhoto, fleet.alternatePhoto, fleet.uploadedPhoto], true);
    await page.goto('/?sortBy=price_desc');
    await page.getByRole('button', { name: 'Abrir galería de Ford Prueba 1', exact: true }).tap();
    const dialog = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
    const stage = dialog.locator('[data-gallery-stage]');
    await expect(stage).toBeVisible();
    await stage.evaluate(async element => { await Promise.all(element.getAnimations().map(animation => animation.finished)); });
    const box = await stage.boundingBox();
    if (!box) throw new Error('No se encontró la zona táctil');
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', { rate: 3 });
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: { x: number; y: number; id?: number }[]) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints });

    for (let index = 0; index < 2; index++) {
      await touch('touchStart', { x: x + 110, y });
      await touch('touchMove', { x: x - 110, y });
      await touch('touchEnd');
    }
    await expect(dialog.getByText('3 de 3')).toBeVisible();

    const photo = stage.locator('[data-active-photo]');
    await expect.poll(() => photo.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    const transform = () => photo.evaluate(img => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(img.parentElement!).transform);
      return { scale: matrix.a, x: matrix.e };
    });
    await touch('touchStart', { x: x - 40, y, id: 1 }, { x: x + 40, y, id: 2 });
    await touch('touchMove', { x: x - 90, y, id: 1 }, { x: x + 90, y, id: 2 });
    await expect.poll(async () => (await transform()).scale).toBeGreaterThan(1.5);
    await touch('touchEnd');

    await touch('touchStart', { x, y });
    await touch('touchMove', { x: x + 60, y });
    await expect.poll(async () => (await transform()).x).toBeGreaterThan(30);
    await touch('touchEnd');

    await page.touchscreen.tap(x, y);
    await page.touchscreen.tap(x, y);
    await expect.poll(transform).toEqual({ scale: 1, x: 0 });
    await expect(dialog.getByText('3 de 3')).toBeVisible();
  } finally {
    await context.close();
  }
});

for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`acompaña el arrastre y cierra la foto con preferencia de movimiento ${reducedMotion}`, async ({ page, baseURL }) => {
    await page.emulateMedia({ reducedMotion });
    await mockFleet(page, String(baseURL));
    await page.goto('/?sortBy=price_desc');
    const target = page.getByRole('button', { name: 'Abrir galería de Ford Prueba 1', exact: true });
    await target.click();
    const dialog = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
    const stage = dialog.locator('[data-gallery-stage]');
    await expect(stage).toBeVisible();
    await expect(stage).toHaveCSS('animation-name', reducedMotion === 'reduce' ? 'none' : 'gallery-photo-entrance');
    const bounds = await stage.boundingBox();
    if (!bounds) throw new Error('Falta la foto activa');
    const x = Math.round(bounds.x + bounds.width / 2);
    const y = Math.round(bounds.y + bounds.height / 3);
    const scrollBefore = await page.evaluate(() => window.scrollY);
    const touch = await page.context().newCDPSession(page);
    const drag = async (distance: number) => {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + distance }] });
    };
    const release = () => touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const offset = () => stage.evaluate(element => new DOMMatrixReadOnly(getComputedStyle(element.firstElementChild!).transform).m42);
    await drag(55);
    await expect.poll(offset).toBe(55);
    await release();
    await expect.poll(offset).toBe(0);
    await drag(150);
    await expect.poll(offset).toBe(150);
    // Leer al terminar el evento permite distinguir el cierre inmediato de la salida animada.
    const presentOnRelease = dialog.evaluate(element => new Promise<boolean>(resolve => {
      window.addEventListener('pointerup', () => queueMicrotask(() => resolve(element.isConnected)), { once: true });
      element.setAttribute('data-observing-release', '');
    }));
    await expect(dialog).toHaveAttribute('data-observing-release', '');
    await release();
    expect(await presentOnRelease).toBe(reducedMotion === 'no-preference');
    await expect(dialog).toHaveCount(0);
    await expect(target).toBeFocused();
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
  });
}

test('abre un solo visor con la tira visible aunque el módulo se demore', async ({ page, baseURL }) => {
  const origin = String(baseURL);
  const fleet = await mockFleet(page, origin);
  fleet.setGallery([fleet.originalPhoto, fleet.alternatePhoto, fleet.uploadedPhoto], true);
  const moduleGate = deferredGate();
  const started = deferredGate();
  await page.route('**/assets/CarLightbox-*.js', async route => {
    started.resolve();
    await moduleGate.promise;
    await route.continue();
  });
  await page.goto('/?sortBy=price_desc');
  const target = page.locator('#catalogo').getByRole('button', { name: 'Abrir galería de Ford Prueba 1', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
  try {
    await target.click();
    await started.promise;
    await expect(dialog).toHaveCount(0);
    await expect(target).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).not.toBe('hidden');
  } finally { moduleGate.resolve(); }
  await expect(dialog.locator('[data-gallery-stage]')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Miniatura 3', exact: true })).toBeEnabled();
  await expect(dialog).toHaveCSS('opacity', '1');
  await expect(dialog).toHaveCSS('transform', 'none');
  await dialog.getByRole('button', { name: 'Imagen siguiente' }).click();
  await expect(dialog.getByText('2 de 3')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(target).toBeFocused();
});

test('pide el inventario privado en paralelo con el código del panel y comparte la lectura', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await login(page);
  const moduleGate = deferredGate();
  const started = deferredGate();
  const readGate = deferredGate();
  fleet.delayInventory(readGate.promise);
  await page.route('**/assets/AdminPanel-*.js', async route => {
    started.resolve();
    await moduleGate.promise;
    await route.continue();
  });
  try {
    await page.goto('/admin/vehiculos?q=Prueba+1+1000', { waitUntil: 'domcontentloaded' });
    await started.promise;
    await expect.poll(() => fleet.inventoryReads.length).toBe(1);
    moduleGate.resolve();
    await expect(page.getByRole('region', { name: 'Inventario de vehículos' })).toBeVisible();
    expect(fleet.inventoryReads).toHaveLength(1);
  } finally { moduleGate.resolve(); readGate.resolve(); }
  await expect(page.getByRole('button', { name: 'Ver fotos de Ford Prueba 1', exact: true })).toBeVisible();
  expect(fleet.inventoryReads).toHaveLength(1);
});

test('centra las acciones del inventario en móviles', async ({ page, baseURL }) => {
  await mockFleet(page, String(baseURL));
  await login(page);
  await page.goto('/admin/vehiculos');
  const row = page.locator('.admin-table-mobile .admin-compact-row').first();
  const buttons = row.locator('.admin-vehicle-actions button');
  await expect(buttons).toHaveText(['Editar', 'Marcar vendido', 'Eliminar']);
  for (const width of [320, 390, 420]) {
    await page.setViewportSize({ width, height: 844 });
    const card = await row.boundingBox();
    const bounds = await buttons.evaluateAll(elements => elements.map(button => button.getBoundingClientRect().toJSON()));
    expect(card).toBeTruthy();
    const left = bounds[0].left - card!.x;
    const right = card!.x + card!.width - bounds[2].right;
    expect(left).toBeGreaterThanOrEqual(0);
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
    for (const button of bounds) {
      expect(button.top).toBe(bounds[0].top);
      expect(button.height).toBeGreaterThanOrEqual(38);
    }
  }
});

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
        expect(body.policy.profiles.powerful.id).toBe('gemini-2.5-pro');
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
      unavailable: false, models: [{ provider: 'google', id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro',
        capabilities: ['audio', 'stream', 'json', 'image'] }] }] });
    return route.fallback();
  });
  await login(page);
  await page.goto('/admin/asesor');
  await page.getByRole('button', { name: 'Modelos y consumo' }).click();
  await expect(page.getByRole('combobox', { name: 'Mediano', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar cambios', exact: true })).toBeDisabled();
  const refresh = page.waitForRequest(req => new URL(req.url()).searchParams.get('refresh') === '1');
  await page.getByRole('button', { name: 'Buscar modelos nuevos' }).click();
  await refresh;
  const profile = page.getByRole('combobox', { name: 'Potente', exact: true });
  await expect(profile).toHaveValue('');
  await expect(profile.locator('option').filter({ hasText: 'gemini-3.6-flash' })).toHaveCount(0);
  await expect(page.getByText(/Guardado: gemini-3.6-flash/)).toBeVisible();
  await profile.selectOption('google:gemini-2.5-pro');
  await page.getByText('Asignación por tarea', { exact: true }).click();
  await page.getByText('Edición escrita de autos', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Edición escrita de autos · Principal' }).selectOption('powerful');
  await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeEnabled();
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('alert')).toContainText('El proveedor limitó las solicitudes.');
  await expect(profile).toHaveValue('google:gemini-2.5-pro');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByText('Configuración de modelos activada.')).toBeVisible();
  await page.getByRole('button', { name: 'Restaurar versión anterior' }).click();
  await expect(profile).toHaveValue('');
  await expect(page.getByText(/Guardado: gemini-3.6-flash/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('el orden por precio es compacto en escritorio y se puede limpiar aunque sea el único filtro', async ({ page, baseURL }) => {
  await mockFleet(page, String(baseURL));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const defaultOrder = page.getByRole('button', { name: 'Ordenar por precio', exact: true });
  const clear = page.getByRole('button', { name: 'Restablecer filtros' });
  await expect(defaultOrder).toBeVisible();
  await expect(defaultOrder).toHaveCSS('white-space', 'nowrap');
  expect((await defaultOrder.boundingBox())?.width).toBeLessThan(180);
  expect((await defaultOrder.boundingBox())?.height).toBeLessThanOrEqual(48);
  await expect(clear).toBeDisabled();
  await defaultOrder.click();
  const priceOptions = page.getByRole('menu', { name: 'Ordenar por precio' }).getByRole('menuitemradio');
  await expect(priceOptions).toHaveText(['Mayor precio', 'Menor precio']);
  await page.getByRole('menuitemradio', { name: 'Mayor precio', exact: true }).click();
  await expect(page).toHaveURL(/sortBy=price_desc/);
  await expect(clear).toBeEnabled();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Ordenar por precio: Mayor precio' })).toBeVisible();
  await expect(clear).toBeEnabled();
  await clear.click();
  await expect(page).toHaveURL(String(baseURL) + '/');
  await expect(defaultOrder).toBeVisible();
  await expect(clear).toBeDisabled();
});

test('usa una consulta canónica y muestra el catálogo guardado durante la revalidación', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  const catalog = page.locator('#catalogo');
  const vehicle = catalog.locator(`a[href="/auto/${vehicleId}"]`).first();
  await page.goto('/?sortBy=price_desc');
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
  const detail = page.getByRole('region', { name: 'Ficha del vehículo' });
  await expect(detail.getByRole('img', { name: 'Ford Prueba 1', exact: true })).toBeVisible();
});

test('abre y vuelve a abrir la asignación de propietarios con una sola lectura privada', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  const original = `${baseURL}/autos/uploads/foto-20000000-0000-4000-8000-000000000001-full.webp`;
  const thumb = original.replace('-full.', '-thumb.');
  fleet.setCover(0, original);
  const requested = new Set<string>();
  await page.route('**/autos/uploads/*.webp', route => {
    requested.add(route.request().url());
    return route.fulfill({ contentType: 'image/png', body: fixturePhoto });
  });
  const prefetch = page.waitForResponse(response => response.url().includes('inventory=all') && response.ok());
  await login(page);
  await prefetch;
  const open = page.getByRole('button', { name: 'Asignar propietarios' });
  const dialog = page.getByRole('dialog', { name: 'Asignar propietarios' });
  for (let attempt = 0; attempt < 2; attempt++) {
    await open.click();
    await expect(dialog.getByRole('heading', { name: 'Ford Prueba 1' })).toBeVisible();
    const cover = dialog.getByRole('img', { name: 'Ford Prueba 1' });
    await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth ? img.currentSrc : '')).toBe(thumb);
    expect([...requested]).toEqual([thumb]);
    await dialog.getByRole('button', { name: 'Cerrar asignación' }).click();
  }
  expect(fleet.inventoryReads).toEqual(['/api/autos?sortBy=price_desc&pageSize=100&photos=all&inventory=all']);
  expect(fleet.overviewReads).toEqual([]);
  expect(fleet.ownerQueueReads).toEqual([]);
});

test('consulta sólo los pendientes si el panel recibió un inventario incompleto', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  fleet.useIncompleteInventory();
  const summary = page.waitForResponse(response => response.url().includes('view=overview') && response.ok());
  await login(page);
  await summary;

  const open = page.getByRole('button', { name: 'Asignar propietarios' });
  const dialog = page.getByRole('dialog', { name: 'Asignar propietarios' });
  for (let attempt = 0; attempt < 2; attempt++) {
    await open.click();
    await expect(dialog.getByRole('heading', { name: 'Ford Prueba 1' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cerrar asignación' }).click();
  }
  expect(fleet.inventoryReads).toHaveLength(1);
  expect(fleet.ownerQueueReads).toEqual(['/api/autos?action=unassigned']);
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
    await expect(dialog.getByRole('status')).toHaveText('Actualizando…');
    await dialog.getByRole('radio', { name: 'Miguel', exact: true }).check();
    await expect(dialog.getByRole('button', { name: 'Guardar y finalizar' })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Cerrar asignación' }).click();
    await page.getByRole('button', { name: 'Ir a autos', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Buscar autos' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ver fotos de Ford Prueba 24', exact: true })).toBeVisible();
    expect(fleet.inventoryReads).toHaveLength(2);
    expect(fleet.overviewReads).toHaveLength(0);
    expect(fleet.ownerQueueReads).toHaveLength(0);
  } finally {
    finish();
  }
});

test('abre el carrusel con el inventario retenido y comparte la actualización en curso', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await login(page);
  const carousel = page.getByRole('button', { name: 'Carrusel de portada Destacados y ciclos' });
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

test('vuelve al inventario mientras guarda una edición con fotos en silencio', async ({ page, baseURL }) => {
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
    await expect(page).toHaveURL('/admin/vehiculos');
    await expect(page.getByText('Subiendo fotos (0/1)')).toHaveCount(0);
    await expect.poll(() => fleet.uploads.length).toBe(1);
    expect(fleet.saves).toEqual([]);
    finishUpload();
    await expect(page.getByText('Guardando vehículo…')).toHaveCount(0);
    await expect.poll(() => fleet.saves.length).toBe(1);
    await expect(page.getByText('Cambios guardados correctamente')).toHaveCount(0);
    finishSave();
    await expect(page.getByText('Cambios guardados correctamente')).toHaveCount(0);
  } finally {
    finishUpload();
    finishSave();
  }
  expect(fleet.uploads).toEqual([expect.objectContaining({ autoId: vehicleId, mimeType: expect.stringMatching(/^image\//) })]);
  const [{ fullLength, bytes }] = fleet.uploads as { fullLength: number; bytes: number }[];
  expect(fullLength).toBeGreaterThan(0);
  expect(bytes).toBeGreaterThan(fullLength);
  expect(fleet.saves).toEqual([expect.objectContaining({ modelo: 'Prueba editada', fotos: [fleet.originalPhoto, fleet.uploadedPhoto] })]);
});

test('muestra la edición confirmada en el catálogo aunque Vercel todavía sirva la revisión anterior', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  const catalog = page.locator('#catalogo');
  await page.goto('/?sortBy=price_desc');
  await expect(catalog.getByRole('link', { name: 'Ver detalle de Ford Prueba 1', exact: true })).toBeVisible();
  await expect.poll(() => fleet.catalogReads.length).toBe(1);
  await login(page);
  await page.goto(`/admin/editar/${vehicleId}`);
  await page.getByRole('textbox', { name: /Modelo y Versión/ }).fill('Edición confirmada');
  fleet.keepPublicCatalogStale();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ver fotos de Ford Edición confirmada' })).toBeVisible();

  await page.goto('/?sortBy=price_desc');
  const updated = catalog.getByRole('link', { name: 'Ver detalle de Ford Edición confirmada', exact: true });
  await expect(updated).toBeVisible();
  await expect.poll(() => fleet.catalogReads).toEqual(['/api/autos', '/api/autos']);
  await expect(catalog.getByRole('alert')).toHaveCount(0);
  await expect(catalog.getByRole('status')).toContainText('24 vehículos');
  const search = page.getByRole('textbox', { name: 'Buscar vehículos' });
  await search.fill('Edición confirmada');
  await search.press('Enter');
  await expect(updated).toBeVisible();
  await expect(catalog.getByRole('status')).toContainText('1 vehículos');
  expect(fleet.catalogReads).toEqual(['/api/autos', '/api/autos']);
});

test('permite reordenar las fotos con teclado en una pantalla de 320 px', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  const fleet = await mockFleet(page, String(baseURL));
  fleet.addExistingPhoto();
  await login(page);
  await page.goto(`/admin/editar/${vehicleId}`);

  const firstImage = page.getByRole('button', { name: 'Ampliar foto 1' }).locator('img');
  await expect(firstImage).toHaveAttribute('src', fleet.originalPhoto);
  const handle = page.getByRole('button', { name: 'Mover foto Portada' });
  await handle.focus();
  const scrollPosition = await page.evaluate(() => window.scrollY);
  await page.keyboard.press('ArrowDown');
  await expect(firstImage).toHaveAttribute('src', fleet.alternatePhoto);
  await expect(page.getByRole('button', { name: 'Mover foto Actual' })).toBeFocused();
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollPosition);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('el aviso de borrador recibe foco y Escape antes que la cotización en 320 px', async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await mockFleet(page, String(baseURL));
  await login(page);
  const nav = page.getByRole('navigation', { name: 'Navegación móvil' });
  await nav.getByRole('button', { name: 'Publicar vehículo', exact: true }).click();
  await page.getByRole('textbox', { name: /Modelo y Versión/ }).fill('Borrador abierto');
  await nav.getByRole('button', { name: 'Abrir herramientas' }).click();
  await page.getByRole('button', { name: 'Cotización del Dólar', exact: true }).click();
  const rate = page.getByRole('dialog', { name: 'Cotización del dólar' });
  await expect(rate).toBeVisible();
  await page.evaluate(() => window.history.back());
  const draft = page.getByRole('dialog', { name: '¿Guardar antes de salir?' });
  const continueEditing = draft.getByRole('button', { name: 'Continuar editando' });
  await expect(continueEditing).toBeFocused();
  expect(await continueEditing.evaluate(element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  })).toBe(true);
  await page.keyboard.press('Escape');
  await expect(draft).toHaveCount(0);
  await expect(rate.getByRole('button', { name: 'Cerrar cotización' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(rate).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /Modelo y Versión/ })).toHaveValue('Borrador abierto');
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
    await expect(page.getByText('Cambios guardados correctamente')).toHaveCount(0);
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
    await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', /^blob:/);
    await expect(gallery.getByRole('button', { name: 'Cerrar galería' })).toBeEnabled();
    await expect.poll(() => fleet.crops.length).toBe(1);
    await expect(gallery.getByRole('status')).toHaveCount(0);
    await expect(gallery.getByRole('alert')).toHaveCount(0);
    expect(fleet.crops[0]).toEqual({ index: 0, originalUrl: fleet.originalPhoto, url: fleet.uploadedPhoto });
  } finally {
    finish();
  }
  const gallery = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
  await expect(page.getByRole('status').filter({ hasText: 'La foto cambió. Volvé a abrir la galería.' })).toBeVisible();
  await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', fleet.originalPhoto);
  await expect(gallery.getByRole('button', { name: 'Recortar imagen' })).toBeEnabled();
});

test('permite cerrar y reabrir la galería mientras se confirma el recorte en silencio', async ({ page, baseURL }) => {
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
    await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', /^blob:/);
    await expect.poll(() => fleet.crops.length).toBe(1);
    await expect(gallery.getByRole('status')).toHaveCount(0);
    await gallery.getByRole('button', { name: 'Cerrar galería' }).click();
    await expect(filter).toBeEnabled();
    await openGallery.click();
    await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', /^blob:/);
    finishSave();
    await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', fleet.uploadedPhoto);
    await expect(page.getByText('Recorte guardado correctamente')).toHaveCount(0);
  } finally {
    finishSave();
    finishList();
  }
});

test('encola dos recortes del mismo auto, muestra ambos y conserva el orden con la primera confirmación demorada', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  fleet.addExistingPhoto();
  fleet.confirmCrops();
  await login(page);
  await page.goto('/admin/vehiculos');
  const filter = page.getByRole('textbox', { name: 'Buscar autos' });
  await filter.fill('Prueba 1 1000');
  await filter.press('Enter');
  await page.getByRole('button', { name: 'Ver fotos de Ford Prueba 1', exact: true }).click();
  const gallery = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
  const editor = page.getByRole('dialog', { name: 'Recortar imagen' });
  const crop = async () => {
    await gallery.getByRole('button', { name: 'Recortar imagen' }).click();
    await editor.getByRole('button', { name: '4:3' }).click();
    await editor.getByRole('button', { name: 'Aplicar' }).click();
    await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', /^blob:/);
  };
  let finish = () => {};
  fleet.delaySave(new Promise<void>(resolve => { finish = resolve; }));
  try {
    await crop();
    await expect.poll(() => fleet.crops.length).toBe(1);
    await gallery.getByRole('button', { name: 'Miniatura 2' }).click();
    await crop();
    expect(fleet.crops).toHaveLength(1);
    await gallery.getByRole('button', { name: 'Miniatura 1' }).click();
    await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', /^blob:/);
    await expect(gallery.getByRole('status')).toHaveCount(0);
  } finally {
    finish();
  }
  await expect.poll(() => fleet.crops).toEqual([
    { index: 0, originalUrl: fleet.originalPhoto, url: fleet.uploadedPhoto },
    { index: 1, originalUrl: fleet.alternatePhoto, url: fleet.uploadedPhoto },
  ]);
});

test('comparte la vista pendiente entre pestañas y conserva el orden del mismo vehículo', async ({ page, context, baseURL }) => {
  const fleet = await mockFleet(context, String(baseURL));
  fleet.addExistingPhoto();
  fleet.confirmCrops();
  const second = await context.newPage();
  const openGallery = async (tab: Page) => {
    await login(tab);
    await tab.goto('/admin/vehiculos');
    const filter = tab.getByRole('textbox', { name: 'Buscar autos' });
    await filter.fill('Prueba 1 1000');
    await filter.press('Enter');
    await tab.getByRole('button', { name: 'Ver fotos de Ford Prueba 1', exact: true }).click();
    return tab.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
  };
  const crop = async (tab: Page) => {
    await tab.getByRole('button', { name: 'Recortar imagen' }).click();
    const editor = tab.getByRole('dialog', { name: 'Recortar imagen' });
    await editor.getByRole('button', { name: '4:3' }).click();
    await editor.getByRole('button', { name: 'Aplicar' }).click();
    await expect(editor).toBeHidden();
  };
  const firstGallery = await openGallery(page);
  const secondGallery = await openGallery(second);
  let finish = () => {};
  fleet.delaySave(new Promise<void>(resolve => { finish = resolve; }));
  try {
    await crop(page);
    await expect.poll(() => fleet.crops.length).toBe(1);
    await expect(firstGallery.locator('[data-active-photo]')).toHaveAttribute('src', /^blob:/);
    await expect(secondGallery.locator('[data-active-photo]')).toHaveAttribute('src', /^blob:/);
    await secondGallery.getByRole('button', { name: 'Miniatura 2' }).click();
    await crop(second);
    await expect(secondGallery.locator('[data-active-photo]')).toHaveAttribute('src', /^blob:/);
    expect(fleet.crops).toHaveLength(1);
  } finally {
    finish();
  }
  await expect.poll(() => fleet.crops.map(item => (item as { index: number }).index)).toEqual([0, 1]);
});

test('reanuda un recorte al recargar con el mismo identificador y sin volver a subir el archivo', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  fleet.confirmCrops();
  await login(page);
  await page.goto('/admin/vehiculos');
  const filter = page.getByRole('textbox', { name: 'Buscar autos' });
  await filter.fill('Prueba 1 1000');
  await filter.press('Enter');
  const open = page.getByRole('button', { name: 'Ver fotos de Ford Prueba 1', exact: true });
  await open.click();
  await page.getByRole('button', { name: 'Recortar imagen' }).click();
  const editor = page.getByRole('dialog', { name: 'Recortar imagen' });
  await editor.getByRole('button', { name: '4:3' }).click();
  let finish = () => {};
  fleet.delaySave(new Promise<void>(resolve => { finish = resolve; }));
  try {
    await editor.getByRole('button', { name: 'Aplicar' }).click();
    await expect.poll(() => fleet.cropOperations.length).toBe(1);
    await page.reload();
    await open.click();
    const gallery = page.getByRole('dialog', { name: 'Galería de Ford Prueba 1' });
    await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', /^blob:/);
    await expect.poll(() => fleet.cropOperations.length).toBe(2);
    expect(fleet.cropOperations[0]).toBeTruthy();
    expect(fleet.cropOperations[1]).toBe(fleet.cropOperations[0]);
    expect(fleet.uploads).toHaveLength(1);
    finish();
    await expect(gallery.locator('[data-active-photo]')).toHaveAttribute('src', fleet.uploadedPhoto);
  } finally {
    finish();
  }
});

test('mueve un vehículo a Vendidos en el panel sin esperar la escritura', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await login(page);
  await page.goto('/admin/vehiculos');
  const filter = page.getByRole('textbox', { name: 'Buscar autos' });
  await filter.fill('Prueba 1 1000');
  await filter.press('Enter');
  await page.getByRole('button', { name: 'Marcar vendido', exact: true }).click();
  let finish = () => {};
  fleet.delaySave(new Promise<void>(resolve => { finish = resolve; }));
  try {
    const modal = page.getByRole('dialog');
    await modal.getByRole('button', { name: 'Marcar vendido', exact: true }).click();
    await expect(modal).toHaveCount(0);
    await expect.poll(() => fleet.sales.length).toBe(1);
    await expect(page.getByRole('button', { name: 'Ver fotos de Ford Prueba 1', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Vendidos', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Ver fotos de Ford Prueba 1', exact: true })).toBeVisible();
    await expect(page.getByText('Vehículo guardado como vendido')).toHaveCount(0);
  } finally {
    finish();
  }
});

test('refleja la cotización en el panel mientras la escritura espera', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  await login(page);
  const rate = page.getByRole('button', { name: 'Actualizar cotización' });
  await expect(rate).toContainText('1.500');
  await rate.click();
  const modal = page.getByRole('dialog', { name: 'Cotización del dólar' });
  await modal.getByRole('spinbutton', { name: /Nueva cotización/ }).fill('1600');
  let finish = () => {};
  fleet.delaySave(new Promise<void>(resolve => { finish = resolve; }));
  try {
    await modal.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(modal).toHaveCount(0);
    await expect.poll(() => fleet.rates).toEqual([1600]);
    await expect(rate).toContainText('1.600');
    await expect(page.getByText('Cotización actualizada correctamente')).toHaveCount(0);
  } finally {
    finish();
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
    await expect(page.getByText('Guardando vehículo…')).toHaveCount(0);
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
  await expect(page.getByText('Auto cargado correctamente')).toHaveCount(0);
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
          starts++;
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
      let chunks = 0;
      let starts = 0;
      let recorderStarts = 0;
      let microphone: MediaStreamTrack | undefined;
      MediaRecorder.prototype.start = function (timeslice?: number) {
        recorderStarts++;
        microphone = this.stream.getAudioTracks()[0];
        this.addEventListener('dataavailable', event => { bytes += event.data.size; chunks++; });
        return original.call(this, timeslice);
      };
      Object.defineProperty(window, 'voiceFixtureBytes', { get: () => bytes });
      Object.defineProperty(window, 'voiceFixtureRecognitionStarts', { get: () => starts });
      Object.defineProperty(window, 'voiceFixtureCapture', { value: {
        get chunks() { return chunks; },
        get starts() { return recorderStarts; },
        setMuted(muted: boolean) {
          if (!microphone) throw new Error('El micrófono todavía no está activo');
          microphone.enabled = !muted;
        },
      } });
    }, { native, text });
  }

  for (const native of [true, false]) {
    test(navigatorLabel(native), async ({ page, baseURL }) => {
      await mockFleet(page, String(baseURL));
      await installSpeech(page, native, 'This is the wrong language');
      const spoken = 'Ford Ranger 2023. No, 2024. Veintiocho mil dólares.';
      const confirmed = spoken.replace('Veintiocho', 'Veintinueve');
      let transcriptions = 0;
      let drafts = 0;
      await page.route('**/api/transcribe*', async route => {
        transcriptions++;
        const req = route.request();
        expect(new URL(req.url()).search).toBe('');
        expect(req.headers().authorization).toBe(`Bearer ${adminToken}`);
        const headers = req.headers();
        expect(headers['content-type']).toBe('application/octet-stream');
        expect(headers['x-transcription-mime-type']).toBe('audio/webm');
        expect(headers['x-transcription-context']).toBe('admin');
        if (native) expect(decodeURIComponent(headers['x-transcription-vocabulary'] ?? '')).toBe('Ford Prueba 1');
        else expect(headers['x-transcription-vocabulary']).toBeUndefined();
        expect(req.postDataBuffer()?.length).toBeGreaterThan(2000);
        return route.fulfill({ json: { text: spoken } });
      });
      await page.route('**/api/parse-car', async route => {
        drafts++;
        const payload = route.request().postDataJSON();
        expect(payload).toMatchObject({ inputMode: 'voice', text: confirmed });
        expect(payload).not.toHaveProperty('alternateText');
        return route.fulfill({ json: { result: { marca: 'Ford', modelo: 'Ranger', anio: 2024, respuestaAsistente: 'Listo.' } } });
      });
      await login(page);
      if (native) await page.goto(`/admin/editar/${vehicleId}`);
      else await page.getByRole('navigation', { name: 'Navegación móvil' }).getByRole('button', { name: 'Publicar vehículo', exact: true }).click();
      await page.getByRole('button', { name: native ? 'Editar con voz' : 'Cargar con voz' }).click();
      const voice = page.getByRole('region', { name: 'Dictado del vehículo' });
      await page.waitForFunction(() => Number(Reflect.get(window, 'voiceFixtureBytes')) > 2000);
      if (native) {
        const chunksBeforePause = await page.evaluate(() => {
          const capture = Reflect.get(window, 'voiceFixtureCapture');
          capture.setMuted(true);
          return Number(capture.chunks);
        });
        await page.waitForFunction(start => Number(Reflect.get(window, 'voiceFixtureCapture').chunks) >= start + 8, chunksBeforePause);
        await expect(voice.getByRole('button', { name: 'Finalizar dictado' })).toBeVisible();
        expect(transcriptions).toBe(0);
        const chunksBeforeResuming = await page.evaluate(() => {
          const capture = Reflect.get(window, 'voiceFixtureCapture');
          capture.setMuted(false);
          return Number(capture.chunks);
        });
        await page.waitForFunction(start => Number(Reflect.get(window, 'voiceFixtureCapture').chunks) > start, chunksBeforeResuming);
      }
      expect(await page.evaluate(() => Reflect.get(window, 'voiceFixtureCapture').starts)).toBe(1);
      expect(await page.evaluate(() => Reflect.get(window, 'voiceFixtureRecognitionStarts'))).toBe(0);
      await expect(voice.getByText('This is the wrong language')).toHaveCount(0);
      expect(transcriptions).toBe(0);
      await voice.getByRole('button', { name: 'Finalizar dictado' }).click();
      await expect(voice.getByText(spoken, { exact: true })).toBeVisible();
      expect(transcriptions).toBe(1);
      expect(drafts).toBe(0);
      await voice.getByRole('button', { name: 'Editar texto' }).click();
      await voice.getByRole('textbox', { name: 'Editar transcripción' }).fill(confirmed);
      await voice.getByRole('button', { name: 'Aplicar a la ficha' }).click();
      await expect(page.getByRole('textbox', { name: /Modelo y Versión/ })).toHaveValue('Ranger');
      expect(drafts).toBe(1);
    });
  }

  test('el dictado largo aparece al terminar y se revisa en varios renglones a 320 px', async ({ page, baseURL }) => {
    await mockFleet(page, String(baseURL));
    await page.setViewportSize({ width: 320, height: 760 });
    const spoken = 'Ford Ranger XLT año dos mil veintitrés con cuarenta y cinco mil kilómetros caja automática y color gris. No, no es blanca. El precio es veintiocho mil quinientos dólares.';
    await installSpeech(page, true, spoken);
    let finish = () => {};
    const finishing = new Promise<void>(resolve => { finish = resolve; });
    await page.route('**/api/transcribe*', async route => {
      expect(new URL(route.request().url()).search).toBe('');
      await finishing;
      return route.fulfill({ json: { text: spoken } });
    });
    await page.route('**/api/parse-car', route => route.fulfill({ json: { result: { respuestaAsistente: 'Listo.' } } }));
    await login(page);
    await page.goto(`/admin/editar/${vehicleId}`);
    await page.getByRole('button', { name: 'Editar con voz' }).click();
    const voice = page.getByRole('region', { name: 'Dictado del vehículo' });
    const paragraph = voice.getByText(spoken, { exact: true });
    await page.waitForFunction(() => Number(Reflect.get(window, 'voiceFixtureBytes')) > 2000);
    try {
      await voice.getByRole('button', { name: 'Finalizar dictado' }).click();
      await expect(voice.getByText('Transcribiendo audio…')).toBeVisible();
      await expect(paragraph).toHaveCount(0);
    } finally {
      finish();
    }
    await expect(paragraph).toBeVisible();
    const layout = await paragraph.evaluate(element => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const transcript = element.parentElement!;
      return { lines: range.getClientRects().length, overflow: transcript.scrollWidth - transcript.clientWidth, left: transcript.scrollLeft };
    });
    expect(layout.lines).toBeGreaterThan(1);
    expect(layout).toMatchObject({ overflow: 0, left: 0 });
    await voice.getByRole('button', { name: 'Aplicar a la ficha' }).click();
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
  return native ? 'edita con una sola transcripción aunque el navegador ofrezca Web Speech'
    : 'carga con una sola transcripción si el navegador carece de Web Speech';
}

test('guarda el cupo económico y rota el catálogo sin repetir páginas', async ({ page, baseURL }) => {
  const fleet = await mockFleet(page, String(baseURL));
  let mix: string | undefined;
  await page.route('**/api/config', route => {
    if (route.request().method() === 'PUT') {
      const { clave, valor } = route.request().postDataJSON();
      expect(clave).toBe('catalog_mix');
      mix = valor;
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({ json: { catalog_mix: mix, usd_to_ars_rate: '1500', catalog_version: '1' } });
  });
  await login(page);
  await page.getByRole('button', { name: 'Carrusel de portada Destacados y ciclos' }).click();
  await page.getByRole('button', { name: 'Rotación del catálogo' }).click();
  await expect(page).toHaveURL('/admin/carrusel');
  await expect(page.getByRole('heading', { name: 'Primera página', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
  await page.getByRole('button', { name: '4 de 12', exact: true }).click();
  await expect(page.getByRole('list', { name: 'Posiciones en la primera página' }).locator('.is-economy')).toHaveText([
    /3 · Económico/, /6 · Económico/, /9 · Económico/, /12 · Económico/,
  ]);
  await page.getByRole('button', { name: '1 hora', exact: true }).click();
  await page.getByRole('button', { name: 'Cronograma', exact: true }).click();
  await page.getByRole('button', { name: 'Rotación del catálogo' }).click();
  await expect(page.getByRole('button', { name: '1 hora', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Volver al panel' }).click();
  const confirmation = page.getByRole('dialog', { name: '¿Guardar antes de salir?' });
  await expect(confirmation).toBeVisible();
  expect(mix).toBeUndefined();
  await confirmation.getByRole('button', { name: 'Continuar editando' }).click();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect.poll(() => mix && JSON.parse(mix)).toEqual({ hours: 1, economySlots: 4 });
  await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeDisabled();
  await page.clock.setFixedTime(new Date('2026-11-22T12:01:00Z'));
  await page.goto('/');
  const links = page.locator('#catalogo').getByRole('link', { name: /^Ver detalle de/ });
  const names = () => links.evaluateAll(items => items.map(item => item.getAttribute('aria-label') ?? ''));
  const economicCount = async () => (await names()).filter(name => Number(name.split(' ').at(-1)) > 12).length;
  await expect(page.getByRole('button', { name: 'Ordenar por precio', exact: true })).toHaveText('Ordenar por precio');
  await expect.poll(economicCount).toBe(4);
  const first = await names();
  expect(first).toHaveLength(12);
  await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect.poll(async () => new Set([...first, ...await names()]).size).toBe(24);
  await page.getByRole('button', { name: 'Anterior', exact: true }).click();
  await expect.poll(names).toEqual(first);
  expect(fleet.catalogReads.length).toBeLessThanOrEqual(1);
  await page.clock.setFixedTime(new Date('2026-11-22T13:01:00Z'));
  await page.reload();
  await expect.poll(economicCount).toBe(4);
  expect(await names()).not.toEqual(first);
});

test('CentroAI revela una ráfaga de texto y mantiene arriba el comienzo de cada turno', async ({ page, baseURL }) => {
  await mockFleet(page, String(baseURL));
  const answer = Array.from({ length: 24 }, (_, index) =>
    `Opción ${index + 1}. Podés consultar el año, el kilometraje y los detalles publicados en la ficha.`).join('\n\n');
  await page.route('**/api/chat', route => route.fulfill({ contentType: 'text/plain; charset=utf-8', body: answer }));
  await page.goto('/');
  const launcher = page.getByRole('button', { name: 'Abrir asistente virtual CentroAI' });
  await launcher.click();
  const chat = page.getByRole('region', { name: 'Conversación con CentroAI' });
  const messages = chat.getByRole('region', { name: 'Historial de mensajes' });
  const latestTurn = messages.locator('.centroai-latest-turn');
  const turnTop = () => latestTurn.evaluate(turn => {
    const element = turn as HTMLElement;
    const container = element.offsetParent as HTMLDivElement;
    return element.offsetTop - container.scrollTop - parseFloat(getComputedStyle(container).paddingTop);
  });
  const pageTop = await page.evaluate(() => window.scrollY);
  const positions = messages.evaluate(element => new Promise<number[]>((resolve, reject) => {
    const samples: number[] = [];
    const timeout = setTimeout(() => {
      observer.disconnect();
      reject(new Error('La respuesta de prueba no se completó.'));
    }, 5000);
    const observer = new MutationObserver(() => {
      const content = element.textContent ?? '';
      if (!content.includes('Opción 1.')) return;
      if (!content.includes('Opción 24.')) {
        samples.push(element.scrollTop);
        return;
      }
      samples.push(element.scrollTop);
      observer.disconnect();
      clearTimeout(timeout);
      resolve(samples);
    });
    observer.observe(element, { childList: true, characterData: true, subtree: true });
  }));
  await chat.getByRole('button', { name: 'Ver autos en stock' }).click();
  const samples = await positions;
  expect(samples.length).toBeGreaterThan(3);
  expect(Math.max(...samples) - Math.min(...samples)).toBeLessThanOrEqual(1);
  expect(Math.abs(await turnTop())).toBeLessThanOrEqual(1);
  await expect(latestTurn.getByText(/Opción 1\./)).toBeInViewport();
  await expect(latestTurn.getByText(/Opción 24\./)).not.toBeInViewport();
  await expect(chat.getByRole('button', { name: /otra respuesta|reintentar consulta/i })).toHaveCount(0);

  await messages.hover();
  await page.mouse.wheel(0, 190);
  await expect.poll(turnTop).toBeLessThan(-100);
  const readingTop = await turnTop();
  await chat.getByRole('button', { name: 'Cerrar chat' }).click();
  await launcher.click();
  await expect.poll(turnTop).toBe(readingTop);

  const input = chat.getByRole('textbox', { name: 'Mensaje para CentroAI' });
  await input.fill('Compará los vehículos');
  await input.press('Enter');
  await expect(latestTurn.getByText('Compará los vehículos', { exact: false })).toBeInViewport();
  await expect(latestTurn.getByText(/Opción 24\./)).toBeAttached();
  expect(Math.abs(await turnTop())).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => window.scrollY)).toBe(pageTop);
});
