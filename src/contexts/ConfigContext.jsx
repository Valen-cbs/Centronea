import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../lib/apiClient.js';
import { MIGUEL_WHATSAPP_PHONE } from '../../shared/constants.js';
import {
  saveCatalogVersion,
  getStoredCatalogVersion,
  clearCatalogSnapshot,
  clearAutoDetailCache,
} from '../lib/catalogCache.js';
import { clearCatalogQueryCache, clearPhotosCache } from '../services/catalogService.js';

const RATE_STORAGE_KEY = 'centronea_usd_to_ars_rate';
const CAROUSEL_STORAGE_KEY = 'centronea_carousel_config';

const ConfigContext = createContext({
  usdToArsRate: null,
  carouselConfig: null,
  whatsappPhone: MIGUEL_WHATSAPP_PHONE,
  configMap: {},
  configReady: false,
  catalogVersion: null,
  refreshConfig: () => Promise.resolve(),
  updateCarouselConfig: () => Promise.resolve(),
  updateUsdToArsRate: () => {},
});

export function ConfigProvider({ children }) {
  const [usdToArsRate, setUsdToArsRate] = useState(() => {
    try {
      const stored = localStorage.getItem(RATE_STORAGE_KEY) || sessionStorage.getItem(RATE_STORAGE_KEY);
      const parsed = Number(stored);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    } catch {}
    return null;
  });

  const [configReady, setConfigReady] = useState(false);
  const [configMap, setConfigMap] = useState({});

  const [carouselConfig, setCarouselConfig] = useState(() => {
    try {
      const stored = localStorage.getItem(CAROUSEL_STORAGE_KEY);
      if (stored) return JSON.parse(stored);
    } catch {}
    return null;
  });

  const [catalogVersion, setCatalogVersion] = useState(() => getStoredCatalogVersion());

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleVersionChange = (e) => {
      if (e.detail?.version) {
        setCatalogVersion(e.detail.version);
      }
    };
    window.addEventListener('centronea:catalog-version-changed', handleVersionChange);
    return () => window.removeEventListener('centronea:catalog-version-changed', handleVersionChange);
  }, []);

  const refreshConfig = useCallback(async () => {
    try {
      const data = await api.get('/api/config');
      // El CDN puede devolver una versión anterior a una mutación ya confirmada.
      if (data?.catalog_version &&
          Number(data.catalog_version) < Number(getStoredCatalogVersion())) return;
      if (data && typeof data === 'object') {
        setConfigMap(data);
      }
      const rate = Number(data?.usd_to_ars_rate);
      if (Number.isFinite(rate) && rate > 0) {
        setUsdToArsRate(rate);
        try {
          localStorage.setItem(RATE_STORAGE_KEY, String(rate));
        } catch {
          try { sessionStorage.setItem(RATE_STORAGE_KEY, String(rate)); } catch {}
        }
      }
      if (data?.centronea_carousel_config) {
        try {
          const parsed = typeof data.centronea_carousel_config === 'string'
            ? JSON.parse(data.centronea_carousel_config)
            : data.centronea_carousel_config;
          setCarouselConfig(parsed);
          localStorage.setItem(CAROUSEL_STORAGE_KEY, JSON.stringify(parsed));
        } catch {}
      }
      if (data?.catalog_version) {
        const storedVersion = getStoredCatalogVersion();
        const incomingVersion = String(data.catalog_version);
        if (storedVersion && String(storedVersion) !== incomingVersion) {
          clearCatalogSnapshot();
          clearAutoDetailCache();
          clearCatalogQueryCache();
          clearPhotosCache();
          saveCatalogVersion(incomingVersion);
          setCatalogVersion(incomingVersion);
        } else if (!storedVersion) {
          saveCatalogVersion(incomingVersion);
          setCatalogVersion(incomingVersion);
        }
      }
    } finally {
      setConfigReady(true);
    }
  }, []);

  const updateCarouselConfig = useCallback(async (newConfig) => {
    await api.put('/api/config', {
      clave: 'centronea_carousel_config',
      valor: JSON.stringify(newConfig),
    });
    setCarouselConfig(newConfig);
    setConfigMap((current) => ({ ...current, centronea_carousel_config: JSON.stringify(newConfig) }));
    try {
      localStorage.setItem(CAROUSEL_STORAGE_KEY, JSON.stringify(newConfig));
    } catch {}
  }, []);

  const updateUsdToArsRate = useCallback((value) => {
    const rate = Number(value);
    if (!Number.isFinite(rate) || rate <= 0) return;
    setUsdToArsRate(rate);
    try { localStorage.setItem(RATE_STORAGE_KEY, String(rate)); } catch {}
  }, []);

  useEffect(() => {
    refreshConfig().catch(err => console.warn('No se pudo cargar la configuración:', err));
  }, [refreshConfig]);

  const lastFocusRefreshRef = useRef(0);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastFocusRefreshRef.current >= 15_000) {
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
  const effectiveCatalogVersion = (Number(catalogVersion) > Number(configMap?.catalog_version || 0))
    ? catalogVersion
    : (configMap?.catalog_version || catalogVersion || getStoredCatalogVersion());

  const value = React.useMemo(
    () => ({ usdToArsRate, carouselConfig, whatsappPhone, configMap, configReady, catalogVersion: effectiveCatalogVersion, refreshConfig, updateCarouselConfig, updateUsdToArsRate }),
    [usdToArsRate, carouselConfig, whatsappPhone, configMap, configReady, effectiveCatalogVersion, refreshConfig, updateCarouselConfig, updateUsdToArsRate]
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
