import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../lib/apiClient.js';

const DEFAULT_RATE = 1450;

const ConfigContext = createContext({
  usdToArsRate: DEFAULT_RATE,
  refreshConfig: () => Promise.resolve(),
});

export function ConfigProvider({ children }) {
  const [usdToArsRate, setUsdToArsRate] = useState(DEFAULT_RATE);

  const refreshConfig = useCallback(async () => {
    try {
      const data = await api.get('/api/config');
      const rate = Number(data?.usd_to_ars_rate);
      if (Number.isFinite(rate) && rate > 0) {
        setUsdToArsRate(rate);
      }
    } catch (err) {
      console.warn('No se pudo cargar la configuración, usando cotización por defecto.', err);
    }
  }, []);

  useEffect(() => {
    refreshConfig();
  }, [refreshConfig]);

  const value = React.useMemo(() => ({ usdToArsRate, refreshConfig }), [usdToArsRate, refreshConfig]);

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
