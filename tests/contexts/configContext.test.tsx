/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConfigProvider, useConfig } from '../../src/contexts/ConfigContext.jsx';
import MiguelWhatsAppButton from '../../src/components/MiguelWhatsAppButton.jsx';
import WhatsAppButton from '../../src/components/WhatsAppButton.jsx';
import { MIGUEL_WHATSAPP_PHONE } from '../../shared/constants.js';
import { api } from '../../src/lib/apiClient.js';
import * as catalogCache from '../../src/lib/catalogCache.js';
import * as catalogService from '../../src/services/catalogService.js';

function TestConsumer() {
  const { whatsappPhone, usdToArsRate, configReady, catalogVersion, carouselConfig, configMap, updateUsdToArsRate, updateCarouselConfig, refreshConfig } = useConfig();
  return (
    <div>
      <span data-testid="status">{configReady ? 'ready' : 'loading'}</span>
      <span data-testid="phone">{whatsappPhone}</span>
      <span data-testid="rate">{usdToArsRate}</span>
      <span data-testid="version">{catalogVersion}</span>
      <span data-testid="carousel">{JSON.stringify(carouselConfig)}</span>
      <span data-testid="config-rate">{configMap.usd_to_ars_rate}</span>
      <button onClick={() => updateUsdToArsRate(1600, '300')}>Actualizar</button>
      <button onClick={() => updateUsdToArsRate(1700)}>Actualizar sin versión</button>
      <button onClick={() => updateCarouselConfig({ initialCars: [{ id: 'new-selection' }] })}>Guardar carrusel</button>
      <button onClick={() => refreshConfig()}>Refrescar</button>
    </div>
  );
}

describe('ConfigContext & WhatsApp Dynamic Integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('recupera y propaga exitosamente whatsapp_phone desde /api/config (Neon DB)', async () => {
    const neonCustomPhone = '5493624888999';
    vi.spyOn(api, 'get').mockResolvedValue({
      whatsapp_phone: neonCustomPhone,
      usd_to_ars_rate: '1450',
    });

    render(
      <ConfigProvider>
        <TestConsumer />
      </ConfigProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });

    expect(screen.getByTestId('phone').textContent).toBe(neonCustomPhone);
    expect(screen.getByTestId('rate').textContent).toBe('1450');
  });

  it('utiliza el fallback seguro MIGUEL_WHATSAPP_PHONE si Neon no tiene la clave', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      usd_to_ars_rate: '1400',
    });

    render(
      <ConfigProvider>
        <TestConsumer />
      </ConfigProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });

    expect(screen.getByTestId('phone').textContent).toBe(MIGUEL_WHATSAPP_PHONE);
  });

  it('MiguelWhatsAppButton renderiza el enlace directo con el número de Neon', async () => {
    const customNeonPhone = '5493624777111';
    vi.spyOn(api, 'get').mockResolvedValue({
      whatsapp_phone: customNeonPhone,
    });

    render(
      <ConfigProvider>
        <MiguelWhatsAppButton />
      </ConfigProvider>
    );

    await waitFor(() => {
      const link = screen.getByRole('link');
      expect(link.getAttribute('href')).toContain(`https://wa.me/${customNeonPhone}`);
    });
  });

  it('WhatsAppButton renderiza el enlace con el número recuperado de Neon', async () => {
    const customNeonPhone = '5493624555222';
    vi.spyOn(api, 'get').mockResolvedValue({
      whatsapp_phone: customNeonPhone,
    });

    const fakeAuto = { marca: 'Toyota', modelo: 'Yaris', anio: 2021 };

    render(
      <ConfigProvider>
        <WhatsAppButton auto={fakeAuto} url="https://centronea.com/auto/1" />
      </ConfigProvider>
    );

    await waitFor(() => {
      const link = screen.getByRole('link');
      expect(link.getAttribute('href')).toContain(`https://wa.me/${customNeonPhone}`);
    });
  });

  it('retiene el snapshot de arranque mientras invalida otras cachés al detectar una revisión nueva', async () => {
    vi.spyOn(catalogCache, 'getStoredCatalogVersion').mockReturnValue('100');
    const spyClearSnapshot = vi.spyOn(catalogCache, 'clearCatalogSnapshot');
    const spyClearDetail = vi.spyOn(catalogCache, 'clearAutoDetailCache');
    const spyClearQuery = vi.spyOn(catalogService, 'clearCatalogQueryCache');
    const spyClearPhotos = vi.spyOn(catalogService, 'clearPhotosCache');
    const spySaveVersion = vi.spyOn(catalogCache, 'saveCatalogVersion');

    vi.spyOn(api, 'get').mockResolvedValue({
      catalog_version: '200',
    });

    render(
      <ConfigProvider>
        <TestConsumer />
      </ConfigProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });

    expect(spyClearSnapshot).not.toHaveBeenCalled();
    expect(spyClearDetail).toHaveBeenCalled();
    expect(spyClearQuery).toHaveBeenCalled();
    expect(spyClearPhotos).toHaveBeenCalled();
    expect(spySaveVersion).toHaveBeenCalledWith('200', { notify: false });
  });

  it('no purga las cachés locales si la versión entrante es idéntica a la almacenada', async () => {
    vi.spyOn(catalogCache, 'getStoredCatalogVersion').mockReturnValue('200');
    const spyClearSnapshot = vi.spyOn(catalogCache, 'clearCatalogSnapshot');

    vi.spyOn(api, 'get').mockResolvedValue({
      catalog_version: '200',
    });

    render(
      <ConfigProvider>
        <TestConsumer />
      </ConfigProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });

    expect(spyClearSnapshot).not.toHaveBeenCalled();
  });
});

describe('ConfigContext cache coherence and refresh races', () => {
  const snapshotKey = 'centronea_default_catalog_cache_v3';
  const rateKey = 'centronea_usd_to_ars_rate';
  const carouselKey = 'centronea_carousel_config';

  const deferred = () => Promise.withResolvers<Record<string, string>>();

  async function mount() {
    render(<ConfigProvider><TestConsumer /></ConfigProvider>);
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('ready'));
  }

  async function seedCaches() {
    await catalogService.fetchAutosRows();
    await catalogService.fetchAndCachePhotos('one', 'old');
    catalogCache.saveCachedDetail('one', { id: 'one', revision: 'old' });
  }

  function emitStorage(key: string, newValue: string | null) {
    window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea: localStorage }));
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    catalogService.clearCatalogQueryCache();
    catalogService.clearPhotosCache();
    catalogCache.clearAutoDetailCache();
    vi.spyOn(api, 'get').mockImplementation(async url => {
      if (url === '/api/config') return { catalog_version: '200', usd_to_ars_rate: '1500' };
      if (url === '/api/autos') return { data: [{ id: 'one', revision: 'old' }], total: 1, version: '200' };
      return { fotos: ['cover', 'interior'], revision: 'old', version: '200' };
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    ['catalog version', catalogCache.CATALOG_VERSION_STORAGE_KEY, '300'],
    ['rate', rateKey, '1600'],
  ])('clears tab memory on a cross-tab %s update without deleting the other tab snapshot', async (_name, key, value) => {
    await mount();
    await seedCaches();
    const clearSnapshot = vi.spyOn(catalogCache, 'clearCatalogSnapshot');
    const clearQuery = vi.spyOn(catalogService, 'clearCatalogQueryCache');
    const clearPhotos = vi.spyOn(catalogService, 'clearPhotosCache');
    const sharedSnapshot = JSON.stringify({ data: [{ id: 'fresh' }], total: 1, version: '300', timestamp: Date.now() });
    localStorage.setItem(snapshotKey, sharedSnapshot);
    localStorage.setItem(key, value);

    act(() => emitStorage(key, value));

    expect(clearQuery).toHaveBeenCalledOnce();
    if (key === rateKey) {
      expect(clearPhotos).not.toHaveBeenCalled();
      expect(catalogCache.getCachedDetail('one')).toMatchObject({ id: 'one', revision: 'old' });
      expect(catalogService.getCachedPhotos('one', 'old')).toEqual(['cover', 'interior']);
    } else {
      expect(clearPhotos).toHaveBeenCalledOnce();
      expect(catalogCache.getCachedDetail('one')).toBeNull();
      expect(catalogService.getCachedPhotos('one', 'old')).toBeNull();
    }
    expect(clearSnapshot).not.toHaveBeenCalled();
    expect(localStorage.getItem(snapshotKey)).toBe(sharedSnapshot);
    expect(screen.getByTestId(key === rateKey ? 'rate' : 'version').textContent).toBe(value);
  });

  it('recognizes a confirmed cross-tab pricing version without discarding media', async () => {
    await mount();
    await seedCaches();
    localStorage.setItem(catalogCache.CATALOG_PRICING_VERSION_STORAGE_KEY, '300');
    localStorage.setItem(catalogCache.CATALOG_VERSION_STORAGE_KEY, '300');
    act(() => emitStorage(catalogCache.CATALOG_VERSION_STORAGE_KEY, '300'));
    expect(catalogCache.getCachedDetail('one')).toMatchObject({ id: 'one', revision: 'old' });
    expect(catalogService.getCachedPhotos('one', 'old')).toEqual(['cover', 'interior']);
    expect(catalogService.getCachedCatalogQuery()).toBeNull();
  });

  it('updates the price on the retained snapshot and preserves the stock revision and media', async () => {
    await mount();
    await seedCaches();
    const observed: { version: unknown; snapshot: unknown; query: unknown; detail: unknown; photos: unknown }[] = [];
    const onChange = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      if (!event.detail.invalidated) return;
      observed.push({
        version: event.detail.version,
        snapshot: catalogCache.readCatalogSnapshot(undefined, { allowStale: true }),
        query: catalogService.getCachedCatalogQuery(),
        photos: catalogService.getCachedPhotos('one', 'old'),
        detail: catalogCache.getCachedDetail('one'),
      });
    };
    window.addEventListener(catalogCache.CATALOG_CHANGED_EVENT, onChange);
    try {
      fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
      expect(observed).toEqual([{ version: '300', snapshot: expect.objectContaining({
        version: '200', pricingVersion: '300', exchangeRate: 1600, data: [{ id: 'one', revision: 'old' }],
      }), query: null,
        photos: ['cover', 'interior'], detail: { id: 'one', revision: 'old' } }]);
      expect(screen.getByTestId('rate').textContent).toBe('1600');
      expect(screen.getByTestId('version').textContent).toBe('300');
    } finally {
      window.removeEventListener(catalogCache.CATALOG_CHANGED_EVENT, onChange);
    }
  });

  it.each([
    ['Actualizar', '1600', '300'],
    ['Actualizar sin versión', '1700', '200'],
  ])('does not overwrite a confirmed rate when an earlier config refresh completes (%s)', async (button, rate, version) => {
    await mount();
    const pending = deferred();
    vi.mocked(api.get).mockReturnValueOnce(pending.promise);
    fireEvent.click(screen.getByRole('button', { name: 'Refrescar' }));
    fireEvent.click(screen.getByRole('button', { name: button }));

    await act(async () => pending.resolve({ catalog_version: '200', usd_to_ars_rate: '1200' }));

    expect(screen.getByTestId('rate').textContent).toBe(rate);
    expect(screen.getByTestId('config-rate').textContent).toBe(rate);
    expect(screen.getByTestId('version').textContent).toBe(version);
  });

  it('does not replace a confirmed carousel selection with an older in-flight config response', async () => {
    await mount();
    const pending = deferred();
    vi.mocked(api.get).mockReturnValueOnce(pending.promise);
    vi.spyOn(api, 'put').mockResolvedValue({ ok: true });
    fireEvent.click(screen.getByRole('button', { name: 'Refrescar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar carrusel' }));
    await waitFor(() => expect(screen.getByTestId('carousel').textContent).toContain('new-selection'));

    await act(async () => pending.resolve({
      catalog_version: '200',
      centronea_carousel_config: JSON.stringify({ initialCars: [{ id: 'old-selection' }] }),
    }));

    expect(screen.getByTestId('carousel').textContent).toContain('new-selection');
    expect(localStorage.getItem(carouselKey)).toContain('new-selection');
  });

  it('uses the current persisted rate and carousel when queued storage events carry older values', async () => {
    await mount();
    localStorage.setItem(rateKey, '1700');
    localStorage.setItem(carouselKey, JSON.stringify({ initialCars: [{ id: 'latest-selection' }] }));
    act(() => {
      emitStorage(rateKey, '1600');
      emitStorage(carouselKey, JSON.stringify({ initialCars: [{ id: 'older-selection' }] }));
    });
    expect(screen.getByTestId('rate').textContent).toBe('1700');
    expect(localStorage.getItem(rateKey)).toBe('1700');
    expect(screen.getByTestId('carousel').textContent).toContain('latest-selection');
  });

  it('throttles focus refreshes to 60 seconds and shares simultaneous refresh requests', async () => {
    let now = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    await mount();
    expect(api.get).toHaveBeenCalledTimes(1);
    act(() => window.dispatchEvent(new Event('focus')));
    now += 59_999;
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(api.get).toHaveBeenCalledTimes(1);
    now += 1;
    const pending = deferred();
    vi.mocked(api.get).mockReturnValueOnce(pending.promise);
    act(() => window.dispatchEvent(new Event('focus')));
    fireEvent.click(screen.getByRole('button', { name: 'Refrescar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Refrescar' }));
    expect(api.get).toHaveBeenCalledTimes(2);
    await act(async () => pending.resolve({ catalog_version: '200', usd_to_ars_rate: '1500' }));
    now += 60_000;
    await act(async () => document.dispatchEvent(new Event('visibilitychange')));
    expect(api.get).toHaveBeenCalledTimes(3);
  });
});

it('ignora configuración antigua sin limpiar cachés ni retroceder la versión', async () => {
  vi.spyOn(catalogCache, 'getStoredCatalogVersion').mockReturnValue('300');
  const clear = vi.spyOn(catalogCache, 'clearCatalogSnapshot');
  const save = vi.spyOn(catalogCache, 'saveCatalogVersion');
  vi.spyOn(api, 'get').mockResolvedValue({ catalog_version: '200' });
  render(<ConfigProvider><TestConsumer /></ConfigProvider>);
  await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('ready'));
  expect(clear).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  expect(catalogCache.getStoredCatalogVersion()).toBe('300');
  vi.restoreAllMocks();
});
