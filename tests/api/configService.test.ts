import { describe, it, assert, expect, vi, beforeEach } from 'vitest';
import { getPublicConfig, getExchangeRate, updateConfigValue } from '../../api/_services/configService.js';
import { getCatalog } from '../../api/_services/autoService.js';
import type * as configRepository from '../../api/_repositories/configRepository.js';
import type * as autosRepository from '../../api/_repositories/autosRepository.js';
import { resetDataCacheForTests } from '../../api/_lib/dataCache.js';

const mockGetAllConfig = vi.fn();
const mockGetConfigValue = vi.fn();
const mockGetCarSummaries = vi.fn();
const mockUpdateConfig = vi.fn();
const mockGetRevision = vi.fn();
const mockGetCatalog = vi.fn();

vi.mock('../../api/_repositories/configRepository.js', () => ({
  getAllConfig: () => mockGetAllConfig(),
  getConfigValue: (key: string) => mockGetConfigValue(key),
  updateConfig: (...args: Parameters<typeof configRepository.updateConfig>) => mockUpdateConfig(...args),
  getCatalogRevision: () => mockGetRevision(),
}));

vi.mock('../../api/_repositories/autosRepository.js', () => ({
  getCarSummariesByIds: (ids: Parameters<typeof autosRepository.getCarSummariesByIds>[0]) => mockGetCarSummaries(ids),
  getPaginatedCatalog: (...args: Parameters<typeof autosRepository.getPaginatedCatalog>) => mockGetCatalog(...args),
}));

describe('configService (Public projection & Exchange rate)', () => {
  beforeEach(() => {
    resetDataCacheForTests();
    vi.clearAllMocks();
  });

  describe('getPublicConfig', () => {
    it('rebuilds the complete projection if the inventory changed after reading config', async () => {
      const id = '00000000-0000-4000-8000-000000000001';
      const carousel = JSON.stringify({ initialCars: [{ id }] });
      mockGetAllConfig.mockResolvedValueOnce({ catalog_version: '40', centronea_carousel_config: carousel, usd_to_ars_rate: '1200' })
        .mockResolvedValueOnce({ catalog_version: '41', centronea_carousel_config: carousel, usd_to_ars_rate: '1300' });
      mockGetCarSummaries.mockResolvedValueOnce({ version: '41', cars: [{ id, precio: 45000 }] })
        .mockResolvedValueOnce({ version: '41', cars: [{ id, precio: 45000 }] });

      const config = await getPublicConfig();
      expect(config).toMatchObject({ catalog_version: '41', usd_to_ars_rate: '1300' });
      assert.isDefined(config.centronea_carousel_config);
      expect(JSON.parse(config.centronea_carousel_config).initialCars).toEqual([{ id, precio: 45000 }]);
      expect(await getPublicConfig()).toEqual(config);
      expect(mockGetCarSummaries).toHaveBeenCalledTimes(2);
    });
    it('drops arbitrary nested carousel settings and internal fields from hydrated cars', async () => {
      const id = '00000000-0000-4000-8000-000000000001';
      mockGetAllConfig.mockResolvedValue({ centronea_carousel_config: JSON.stringify({
        initialCars: [{ id, propietario: 'Miguel' }], cycle1Cars: { secret: 'private' }, internal_notes: 'private',
      }) });
      mockGetCarSummaries.mockResolvedValue({ version: null, cars: [{ id, marca: 'Ford', propietario: 'Miguel', future_secret: 'private' }] });
      const carousel = (await getPublicConfig()).centronea_carousel_config;
      assert.isDefined(carousel);
      const result = JSON.parse(carousel);
      expect(result).toEqual({ initialCars: [{ id, marca: 'Ford' }], cycle1Cars: [] });
    });
    it('filters private keys and only exposes public keys (usd_to_ars_rate, centronea_carousel_config, whatsapp_phone, catalog_version)', async () => {
      mockGetAllConfig.mockResolvedValue({
        usd_to_ars_rate: '1420',
        centronea_carousel_config: JSON.stringify({ intervalHours: 6, initialCars: [] }),
        whatsapp_phone: '5493624966677',
        catalog_version: '1742948250000',
        agent_system_prompt: 'SECRET_PROMPT',
        admin_private_key: 'SECRET_KEY',
      });

      const config = await getPublicConfig();

      expect(config.usd_to_ars_rate).toBe('1420');
      expect(config.centronea_carousel_config).toBeDefined();
      expect(config.whatsapp_phone).toBe('5493624966677');
      expect(config.catalog_version).toBe('1742948250000');
      expect(config.agent_system_prompt).toBeUndefined();
      expect(config.admin_private_key).toBeUndefined();
    });

    it('sanitizes initialCars in centronea_carousel_config by querying repository for valid UUIDs', async () => {
      const validUuid = '00000000-0000-4000-8000-000000000001';
      const fakeCarSummary = { id: validUuid, marca: 'Toyota', modelo: 'Corolla' };

      mockGetAllConfig.mockResolvedValue({
        centronea_carousel_config: JSON.stringify({
          intervalHours: 6,
          initialCars: [{ id: validUuid }, { id: 'not-a-uuid' }],
        }),
      });
      mockGetCarSummaries.mockResolvedValue({ version: null, cars: [fakeCarSummary] });

      const config = await getPublicConfig();
      assert.isDefined(config.centronea_carousel_config);
      const parsed = JSON.parse(config.centronea_carousel_config);

      expect(mockGetCarSummaries).toHaveBeenCalledWith([validUuid]);
      expect(parsed.initialCars).toEqual([fakeCarSummary]);
    });

    it('sanitizes and hydrates cycle1Cars, cycle2Cars and cycle3Cars in centronea_carousel_config', async () => {
      const uuid1 = '00000000-0000-4000-8000-000000000001';
      const uuid2 = '00000000-0000-4000-8000-000000000002';
      const car1 = { id: uuid1, marca: 'Toyota', modelo: 'Corolla' };
      const car2 = { id: uuid2, marca: 'Ford', modelo: 'Ranger' };

      mockGetAllConfig.mockResolvedValue({
        centronea_carousel_config: JSON.stringify({
          initialCars: [{ id: uuid1 }],
          cycle1Cars: [{ id: uuid2 }],
          cycle2Cars: [],
          cycle3Cars: [{ id: 'not-a-valid-uuid' }],
        }),
      });
      mockGetCarSummaries.mockResolvedValue({ version: null, cars: [car1, car2] });

      const config = await getPublicConfig();
      assert.isDefined(config.centronea_carousel_config);
      const parsed = JSON.parse(config.centronea_carousel_config);

      expect(mockGetCarSummaries).toHaveBeenCalledWith([uuid1, uuid2]);
      expect(parsed.initialCars).toEqual([car1]);
      expect(parsed.cycle1Cars).toEqual([car2]);
      expect(parsed.cycle2Cars).toEqual([]);
      expect(parsed.cycle3Cars).toEqual([]);
    });

    it('disallows assigning the same car across multiple cycles in centronea_carousel_config', async () => {
      const uuid1 = '00000000-0000-4000-8000-000000000001';
      const uuid2 = '00000000-0000-4000-8000-000000000002';
      const car1 = { id: uuid1, marca: 'Toyota', modelo: 'Corolla' };
      const car2 = { id: uuid2, marca: 'Ford', modelo: 'Ranger' };

      mockGetAllConfig.mockResolvedValue({
        centronea_carousel_config: JSON.stringify({
          initialCars: [{ id: uuid1 }],
          cycle1Cars: [{ id: uuid1 }, { id: uuid2 }],
          cycle2Cars: [{ id: uuid2 }],
        }),
      });
      mockGetCarSummaries.mockResolvedValue({ version: null, cars: [car1, car2] });

      const config = await getPublicConfig();
      assert.isDefined(config.centronea_carousel_config);
      const parsed = JSON.parse(config.centronea_carousel_config);

      expect(parsed.initialCars).toEqual([car1]);
      expect(parsed.cycle1Cars).toEqual([car2]);
      expect(parsed.cycle2Cars).toEqual([]);
    });
  });

  describe('getExchangeRate', () => {
    it('returns numeric exchange rate when valid positive number', async () => {
      mockGetConfigValue.mockResolvedValue('1350.50');

      const rate = await getExchangeRate();
      expect(rate).toBe(1350.5);
    });

    it('throws HttpError 503 if rate is missing, non-positive or not a number', async () => {
      mockGetConfigValue.mockResolvedValue('0');
      await expect(getExchangeRate()).rejects.toThrow(/cotización no está disponible/);

      resetDataCacheForTests();
      mockGetConfigValue.mockResolvedValue('not-a-number');
      await expect(getExchangeRate()).rejects.toThrow(/cotización no está disponible/);
    });
  });

  it('invalidates a locally cached catalog and publishes the committed revision after a rate change', async () => {
    mockGetCatalog.mockResolvedValueOnce({ data: [], total: 0, version: '30', exchangeRate: '1500' })
      .mockResolvedValueOnce({ data: [], total: 0, version: '31', exchangeRate: '1600' });
    mockUpdateConfig.mockResolvedValue(undefined);
    mockGetRevision.mockResolvedValue('31');
    expect(await getCatalog({ sortBy: 'price_desc' })).toMatchObject({ version: '30', exchangeRate: 1500 });
    expect(await updateConfigValue('usd_to_ars_rate', '1600')).toEqual({ changed: true, version: '31' });
    expect(mockUpdateConfig).toHaveBeenCalledWith('usd_to_ars_rate', '1600', null);
    expect(await getCatalog({ sortBy: 'price_desc' })).toMatchObject({ version: '31', exchangeRate: 1600 });
  });

  it('does not misreport a committed rate update if reading its revision fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockUpdateConfig.mockResolvedValue(undefined);
    mockGetRevision.mockRejectedValueOnce(new Error('Temporary read failure'));
    expect(await updateConfigValue('usd_to_ars_rate', '1600')).toEqual({ changed: true, version: null });
    expect(log).toHaveBeenCalledWith('[config] Cotización confirmada; no se pudo leer su revisión:', 'Temporary read failure');
    log.mockRestore();
  });
});
