import { describe, it, expect, vi, beforeEach } from 'vitest';
import { getPublicConfig, getExchangeRate } from '../../api/_services/configService.js';
import { resetDataCacheForTests } from '../../api/_lib/dataCache.js';

const mockGetAllConfig = vi.fn();
const mockGetConfigValue = vi.fn();
const mockGetCarSummaries = vi.fn();

vi.mock('../../api/_repositories/configRepository.js', () => ({
  getAllConfig: () => mockGetAllConfig(),
  getConfigValue: (key) => mockGetConfigValue(key),
}));

vi.mock('../../api/_repositories/autosRepository.js', () => ({
  getCarSummariesByIds: (ids) => mockGetCarSummaries(ids),
}));

describe('configService (Public projection & Exchange rate)', () => {
  beforeEach(() => {
    resetDataCacheForTests();
    vi.clearAllMocks();
  });

  describe('getPublicConfig', () => {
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
      mockGetCarSummaries.mockResolvedValue([fakeCarSummary]);

      const config = await getPublicConfig();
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
      mockGetCarSummaries.mockResolvedValue([car1, car2]);

      const config = await getPublicConfig();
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
      mockGetCarSummaries.mockResolvedValue([car1, car2]);

      const config = await getPublicConfig();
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
});
