import { MIX_CONFIG_KEY, DEFAULT_MIX } from '../../shared/catalogMix.js';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../lib/apiClient.js';
import { MIGUEL_WHATSAPP_PHONE } from '../../shared/constants.js';
import {
  saveCatalogVersion,
  retainCatalogPricing,
  getStoredCatalogVersion,
  CATALOG_VERSION_STORAGE_KEY,
  CATALOG_PRICING_VERSION_STORAGE_KEY,
  CATALOG_CHANGED_EVENT,
} from '../lib/catalogCache.js';
import { compareCatalogVersions } from '../lib/catalogRevision.js';
import { invalidateCatalogCaches } from '../services/catalogInvalidation.js';
import { updateCachedAdminConfig } from '../services/adminDataService.js';
import type { PropsWithChildren } from 'react';
import type { CatalogVersion, CatalogVersionChange, NumericInput, PublicVehicleRow, VehicleId } from '../types/catalog.js';

const RATE_STORAGE_KEY = 'centronea_usd_to_ars_rate';
const CAROUSEL_STORAGE_KEY = 'centronea_carousel_config';

export type CarouselEntry = VehicleId | PublicVehicleRow;
export interface CarouselConfig {
  initialCars?: CarouselEntry[];
  cycle1Cars?: CarouselEntry[];
  cycle2Cars?: CarouselEntry[];
  cycle3Cars?: CarouselEntry[];
  savedAt?: number | null;
  intervalHours?: number;
  resetHours?: number;
  maxCycles?: number;
  carsPerCycle?: number;
  peakHourStart?: number;
  peakHourEnd?: number;
  cycleOverride?: number | null;
}

interface PublicConfig {
  [MIX_CONFIG_KEY]?: string;
  usd_to_ars_rate?: NumericInput;
  usd_to_ars_revision?: string;
  centronea_carousel_config?: string | CarouselConfig | null;
  whatsapp_phone?: string | null;
  catalog_version?: CatalogVersion | null;
}

interface ConfigContextValue {
  usdToArsRate: number | null;
  carouselConfig: CarouselConfig | null;
  whatsappPhone: string;
  configMap: PublicConfig;
  configReady: boolean;
  catalogVersion: CatalogVersion | null;
  updateCatalogMix(value: typeof DEFAULT_MIX): Promise<void>;
  refreshConfig(): Promise<void>;
  updateCarouselConfig(config: CarouselConfig): Promise<void>;
  updateUsdToArsRate(value: NumericInput, version?: CatalogVersion | null, revision?: string): void;
}

const ConfigContext = createContext<ConfigContextValue>({
  usdToArsRate: null,
  carouselConfig: null,
  whatsappPhone: MIGUEL_WHATSAPP_PHONE,
  configMap: {},
  configReady: false,
  catalogVersion: null,
  updateCatalogMix: () => Promise.resolve(),
  refreshConfig: () => Promise.resolve(),
  updateCarouselConfig: (_config) => Promise.resolve(),
  updateUsdToArsRate: (_value, _version = null) => {},
});

function parseCarouselConfig(value: string): CarouselConfig | null {
  return JSON.parse(value) as CarouselConfig | null;
}

export function ConfigProvider({ children }: PropsWithChildren) {
  const [usdToArsRate, setUsdToArsRate] = useState(() => {
    try {
      const stored = localStorage.getItem(RATE_STORAGE_KEY) || sessionStorage.getItem(RATE_STORAGE_KEY);
      const parsed = Number(stored);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    } catch {}
    return null;
  });

  const [configReady, setConfigReady] = useState(false);
  const [configMap, setConfigMap] = useState<PublicConfig>({});

  const [carouselConfig, setCarouselConfig] = useState(() => {
    try {
      const stored = localStorage.getItem(CAROUSEL_STORAGE_KEY);
      if (stored) return parseCarouselConfig(stored);
    } catch {}
    return null;
  });

  const [catalogVersion, setCatalogVersion] = useState<CatalogVersion | null>(() => getStoredCatalogVersion());
  const rateRef = useRef(usdToArsRate);
  const mutationGenerationRef = useRef(0);
  const pendingRefresh = useRef<Promise<void> | null>(null);
  const lastFocusRefreshRef = useRef(Date.now());

  const applyRate = useCallback((rate: number) => {
    const changed = rateRef.current != null && rateRef.current !== rate;
    rateRef.current = rate;
    setUsdToArsRate(rate);
    try { localStorage.setItem(RATE_STORAGE_KEY, String(rate)); } catch {
      try { sessionStorage.setItem(RATE_STORAGE_KEY, String(rate)); } catch {}
    }
    return changed;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleVersionChange = (event: Event) => {
      const { detail } = event as CustomEvent<CatalogVersionChange>;
      if (detail?.version) {
        setCatalogVersion(detail.version);
      }
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.storageArea && event.storageArea !== window.localStorage) return;
      if (event.key === CATALOG_VERSION_STORAGE_KEY && event.newValue &&
          compareCatalogVersions(event.newValue, getStoredCatalogVersion()) >= 0) {
        // localStorage ya fue actualizado por la otra pestaña. No eliminar su
        // snapshot compartido; retirar sólo la memoria privada de esta pestaña.
        let pricingOnly = false;
        try { pricingOnly = localStorage.getItem(CATALOG_PRICING_VERSION_STORAGE_KEY) === event.newValue; } catch {}
        invalidateCatalogCaches(event.newValue, { snapshot: false, pricingOnly });
        setCatalogVersion(event.newValue);
      } else if (event.key === RATE_STORAGE_KEY) {
        // Los eventos pueden llegar encolados: leer el valor actual evita que
        // un evento anterior sobrescriba lo que otra pestaña acaba de guardar.
        let stored = event.newValue;
        try { stored = localStorage.getItem(RATE_STORAGE_KEY); } catch {}
        const rate = Number(stored);
        if (Number.isFinite(rate) && rate > 0 && rateRef.current !== rate) {
          mutationGenerationRef.current += 1;
          applyRate(rate);
          setConfigMap(current => ({ ...current, usd_to_ars_rate: String(rate), usd_to_ars_revision: undefined }));
          invalidateCatalogCaches(null, { snapshot: false, pricingOnly: true });
        }
      } else if (event.key === CAROUSEL_STORAGE_KEY && event.newValue) {
        try {
          const stored = localStorage.getItem(CAROUSEL_STORAGE_KEY);
          if (!stored) return;
          const carousel = parseCarouselConfig(stored);
          mutationGenerationRef.current += 1;
          setCarouselConfig(carousel);
          setConfigMap(current => ({ ...current, centronea_carousel_config: stored }));
        } catch {}
      }
    };
    window.addEventListener(CATALOG_CHANGED_EVENT, handleVersionChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(CATALOG_CHANGED_EVENT, handleVersionChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, [applyRate]);

  const refreshConfig = useCallback(() => {
    if (pendingRefresh.current) return pendingRefresh.current;
    lastFocusRefreshRef.current = Date.now();
    const generation = mutationGenerationRef.current;
    const request = (async () => {
      try {
        const data = await api.get<PublicConfig | null>('/api/config');
        // También protege cambios sin revisión (p. ej. carrusel o una lectura de
        // revisión fallida después del COMMIT) frente a un GET previo en vuelo.
        if (generation !== mutationGenerationRef.current) return;
        // El CDN puede devolver una versión anterior a una mutación ya confirmada.
        if (data?.catalog_version && getStoredCatalogVersion() &&
            compareCatalogVersions(data.catalog_version, getStoredCatalogVersion()) < 0) return;
        if (data && typeof data === 'object') {
          setConfigMap(data);
        }
        const rate = Number(data?.usd_to_ars_rate);
        const rateChanged = Number.isFinite(rate) && rate > 0 ? applyRate(rate) : false;
        if (data?.centronea_carousel_config) {
          try {
            const parsed = typeof data.centronea_carousel_config === 'string'
              ? parseCarouselConfig(data.centronea_carousel_config)
              : data.centronea_carousel_config;
            setCarouselConfig(parsed);
            localStorage.setItem(CAROUSEL_STORAGE_KEY, JSON.stringify(parsed));
          } catch {}
        }
        if (data?.catalog_version) {
          const storedVersion = getStoredCatalogVersion();
          const incomingVersion = String(data.catalog_version);
          if (rateChanged) retainCatalogPricing(incomingVersion, rate);
          if (storedVersion && String(storedVersion) !== incomingVersion) {
            invalidateCatalogCaches(incomingVersion, { snapshot: false });
            setCatalogVersion(incomingVersion);
          } else if (!storedVersion) {
            saveCatalogVersion(incomingVersion);
            setCatalogVersion(incomingVersion);
          }
          if (rateChanged && storedVersion === incomingVersion) invalidateCatalogCaches(null, { pricingOnly: true });
        } else if (rateChanged) {
          invalidateCatalogCaches(null, { pricingOnly: true });
        }
      } finally {
        setConfigReady(true);
        pendingRefresh.current = null;
      }
    })();
    pendingRefresh.current = request;
    return request;
  }, [applyRate]);

  const updateCarouselConfig = useCallback(async (newConfig: CarouselConfig) => {
    await api.put('/api/config', {
      clave: 'centronea_carousel_config',
      valor: JSON.stringify(newConfig),
    });
    mutationGenerationRef.current += 1;
    setCarouselConfig(newConfig);
    updateCachedAdminConfig('centronea_carousel_config', JSON.stringify(newConfig));
    setConfigMap((current) => ({ ...current, centronea_carousel_config: JSON.stringify(newConfig) }));
    try {
      localStorage.setItem(CAROUSEL_STORAGE_KEY, JSON.stringify(newConfig));
    } catch {}
  }, []);

  const updateCatalogMix = useCallback(async (settings: typeof DEFAULT_MIX) => {
    const valor = JSON.stringify(settings);
    await api.put('/api/config', { clave: MIX_CONFIG_KEY, valor });
    mutationGenerationRef.current += 1;
    setConfigMap(current => ({ ...current, [MIX_CONFIG_KEY]: valor }));
    updateCachedAdminConfig(MIX_CONFIG_KEY, valor);
  }, []);

  const updateUsdToArsRate = useCallback((value: NumericInput, version: CatalogVersion | null = null, revision?: string) => {
    const rate = Number(value);
    if (!Number.isFinite(rate) || rate <= 0) return;
    mutationGenerationRef.current += 1;
    applyRate(rate);
    setConfigMap(current => ({ ...current, usd_to_ars_rate: String(rate),
      ...(revision ? { usd_to_ars_revision: revision } : {}) }));
    updateCachedAdminConfig('usd_to_ars_rate', String(rate));
    if (version != null) retainCatalogPricing(version, rate);
    invalidateCatalogCaches(version, { pricingOnly: true });
  }, [applyRate]);

  useEffect(() => {
    refreshConfig().catch(err => console.warn('No se pudo cargar la configuración:', err));
  }, [refreshConfig]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastFocusRefreshRef.current >= 60_000) {
          lastFocusRefreshRef.current = now;
          refreshConfig().catch(() => {});
        }
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [refreshConfig]);

  const whatsappPhone = configMap?.whatsapp_phone || MIGUEL_WHATSAPP_PHONE;
  const effectiveCatalogVersion = (catalogVersion && (!configMap?.catalog_version || compareCatalogVersions(catalogVersion, configMap.catalog_version) > 0))
    ? catalogVersion
    : (configMap?.catalog_version || catalogVersion || getStoredCatalogVersion());

  const value = React.useMemo(
    () => ({ usdToArsRate, carouselConfig, whatsappPhone, configMap, configReady, catalogVersion: effectiveCatalogVersion, refreshConfig, updateCatalogMix, updateCarouselConfig, updateUsdToArsRate }),
    [usdToArsRate, carouselConfig, whatsappPhone, configMap, configReady, effectiveCatalogVersion, refreshConfig, updateCatalogMix, updateCarouselConfig, updateUsdToArsRate]
  );

  return (
    <ConfigContext.Provider value={value}>
      {children}
    </ConfigContext.Provider>
  );
}

/**
 * Hook para acceder a la cotización USD→ARS desde cualquier componente.
 *
 * @example
 * const { usdToArsRate } = useConfig();
 */
export function useConfig() {
  return useContext(ConfigContext);
}
