/**
 * @vitest-environment happy-dom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { ConfigProvider, useConfig } from '../../src/contexts/ConfigContext.jsx';
import MiguelWhatsAppButton from '../../src/components/MiguelWhatsAppButton.jsx';
import WhatsAppButton from '../../src/components/WhatsAppButton.jsx';
import { MIGUEL_WHATSAPP_PHONE } from '../../shared/constants.js';
import { api } from '../../src/lib/apiClient.js';
import * as catalogCache from '../../src/lib/catalogCache.js';
import * as catalogService from '../../src/services/catalogService.js';

function TestConsumer() {
  const { whatsappPhone, usdToArsRate, configReady } = useConfig();
  return (
    <div>
      <span data-testid="status">{configReady ? 'ready' : 'loading'}</span>
      <span data-testid="phone">{whatsappPhone}</span>
      <span data-testid="rate">{usdToArsRate}</span>
    </div>
  );
}

describe('ConfigContext & WhatsApp Dynamic Integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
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

  it('purga los snapshots y cachés locales cuando detecta una versión más nueva en catalog_version', async () => {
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

    expect(spyClearSnapshot).toHaveBeenCalled();
    expect(spyClearDetail).toHaveBeenCalled();
    expect(spyClearQuery).toHaveBeenCalled();
    expect(spyClearPhotos).toHaveBeenCalled();
    expect(spySaveVersion).toHaveBeenCalledWith('200');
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
