import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/apiClient.js';

const DEFAULT_RATE = 1450;
const CAROUSEL_STORAGE_KEY = 'centronea_carousel_config';

const ConfigContext = createContext({
  usdToArsRate: DEFAULT_RATE,
  carouselConfig: null,
  refreshConfig: () => Promise.resolve(),
  updateCarouselConfig: () => Promise.resolve(),
});

export function ConfigProvider({ children }) {
  const [usdToArsRate, setUsdToArsRate] = useState(DEFAULT_RATE);
  const [carouselConfig, setCarouselConfig] = useState(() => {
    try {
      const stored = localStorage.getItem(CAROUSEL_STORAGE_KEY);
      if (stored) return JSON.parse(stored);
    } catch {}
    return null;
  });

  const refreshConfig = useCallback(async () => {
    try {
      const data = await api.get('/api/config');
      const rate = Number(data?.usd_to_ars_rate);
      if (Number.isFinite(rate) && rate > 0) {
        setUsdToArsRate(rate);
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
    } catch (err) {
      console.warn('No se pudo cargar la configuración, usando cotización por defecto.', err);
    }
  }, []);

  const updateCarouselConfig = useCallback(async (newConfig) => {
    setCarouselConfig(newConfig);
    try {
      localStorage.setItem(CAROUSEL_STORAGE_KEY, JSON.stringify(newConfig));
    } catch {}
    try {
      await api.put('/api/config', {
        clave: 'centronea_carousel_config',
        valor: JSON.stringify(newConfig),
      });
    } catch (err) {
      console.warn('No se pudo guardar la configuración del carrusel en Neon DB:', err);
    }
  }, []);

  useEffect(() => {
    refreshConfig();
  }, [refreshConfig]);

  const value = React.useMemo(
    () => ({ usdToArsRate, carouselConfig, refreshConfig, updateCarouselConfig }),
    [usdToArsRate, carouselConfig, refreshConfig, updateCarouselConfig]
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
