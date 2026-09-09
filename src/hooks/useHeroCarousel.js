import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { fetchAutosRows } from './useAutosCatalog.js';
import { useConfig } from '../contexts/ConfigContext.jsx';
import {
  buildCarouselCycles,
  getActiveCycleInfo,
  DEFAULT_CAROUSEL_CONFIG,
} from '../lib/carouselRotation.js';

const STORAGE_KEY = 'centronea_carousel_config';
const LEGACY_STORAGE_KEY = 'centronea_hero_cars';
const HERO_TOP_CARS_KEY = 'centronea_hero_top_cars_cache_v1';

function readStoredHeroCars() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(HERO_TOP_CARS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length >= 3) return parsed;
  } catch {}
  return null;
}

function saveStoredHeroCars(cars) {
  if (typeof window === 'undefined' || !Array.isArray(cars)) return;
  try {
    sessionStorage.setItem(HERO_TOP_CARS_KEY, JSON.stringify(cars));
  } catch {}
}

export function useHeroCarousel({ autos: initialCatalog = [], totalAutos } = {}) {
  const { carouselConfig: contextConfig, usdToArsRate } = useConfig();
  
  // 1. Inicialización instantánea: caché de sesión o catálogo inicial (0ms)
  const [topCatalogCars, setTopCatalogCars] = useState(() => {
    const stored = readStoredHeroCars();
    if (stored) return stored;
    if (Array.isArray(initialCatalog) && initialCatalog.length > 0) return initialCatalog;
    return [];
  });
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [localConfig, setLocalConfig] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) return JSON.parse(stored);
    } catch {}
    return DEFAULT_CAROUSEL_CONFIG;
  });

  const initialCatalogRef = useRef(initialCatalog);
  initialCatalogRef.current = initialCatalog;
  const initialCatalogLength = Array.isArray(initialCatalog) ? initialCatalog.length : 0;

  // 2. Si el catálogo inicial tiene más autos que nuestro estado actual, sincronizamos
  useEffect(() => {
    if (initialCatalogLength > 0 && topCatalogCars.length === 0) {
      setTopCatalogCars(initialCatalogRef.current);
    }
  }, [initialCatalogLength, topCatalogCars.length]);

  // 3. Consulta diferida solo si el catálogo inicial no cubre los 4 ciclos completos (20 autos)
  // y la base de datos realmente tiene más autos que los cargados inicialmente.
  // IMPORTANTE: Omitimos 'rate' para que la URL (/api/autos?pageSize=20&sortBy=price_desc)
  // sea estricta y compartida por todos los clientes en Vercel Edge CDN (sin fragmentación).
  useEffect(() => {
    let isMounted = true;
    let timerId = null;

    async function loadTopCars() {
      // Si ya tenemos suficientes autos para los 4 ciclos (4 * 5 = 20)
      if (topCatalogCars.length >= 20) return;
      const currentCatalog = initialCatalogRef.current || [];
      
      // Si la cantidad total de autos en BD ya está completamente cubierta, no consultar
      if (totalAutos !== undefined && totalAutos <= currentCatalog.length) return;
      if (currentCatalog.length > 0 && currentCatalog.length < 12) return;

      try {
        const response = await fetchAutosRows({
          pageSize: 20,
          sortBy: 'price_desc',
        });
        const list = response?.autos || response?.data || [];
        if (isMounted && Array.isArray(list) && list.length > 0) {
          setTopCatalogCars(list);
          saveStoredHeroCars(list);
        }
      } catch (err) {
        console.warn('[useHeroCarousel] Error al cargar los autos del Hero:', err);
      }
    }

    // Postergamos la consulta secundaria en idle para dar prioridad absoluta al LCP del catálogo
    if (initialCatalogLength >= 3 || topCatalogCars.length >= 3) {
      if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        const idleId = window.requestIdleCallback(() => {
          timerId = setTimeout(loadTopCars, 2000);
        });
        return () => {
          isMounted = false;
          window.cancelIdleCallback(idleId);
          if (timerId) clearTimeout(timerId);
        };
      }
      timerId = setTimeout(loadTopCars, 2500);
      return () => {
        isMounted = false;
        if (timerId) clearTimeout(timerId);
      };
    }

    loadTopCars();
    return () => {
      isMounted = false;
    };
  }, [topCatalogCars.length, initialCatalogLength, totalAutos]);

  // Sincronizar con el contexto global o cambios en localStorage
  useEffect(() => {
    if (contextConfig) {
      setLocalConfig(contextConfig);
    }
  }, [contextConfig]);

  // Timer para comprobar rotación cada 30 segundos
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(Date.now());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  // La configuración efectiva combina contexto, localStorage y valores por defecto
  const activeConfig = useMemo(() => {
    const base = contextConfig || localConfig || DEFAULT_CAROUSEL_CONFIG;
    return {
      ...DEFAULT_CAROUSEL_CONFIG,
      ...base,
    };
  }, [contextConfig, localConfig]);

  // Construir los 4 ciclos dinámicos
  const cycles = useMemo(() => {
    return buildCarouselCycles({
      catalogCars: topCatalogCars,
      initialCars: activeConfig.initialCars,
      maxCycles: activeConfig.maxCycles || 4,
      carsPerCycle: activeConfig.carsPerCycle || 5,
      rate: usdToArsRate,
    });
  }, [topCatalogCars, activeConfig.initialCars, activeConfig.maxCycles, activeConfig.carsPerCycle, usdToArsRate]);

  // Información del ciclo activo actualmente
  const activeCycleInfo = useMemo(() => {
    return getActiveCycleInfo({
      savedAt: activeConfig.savedAt,
      intervalHours: activeConfig.intervalHours || 6,
      resetHours: activeConfig.resetHours || 24,
      maxCycles: activeConfig.maxCycles || 4,
      cycleOverride: activeConfig.cycleOverride,
      now: currentTime,
    });
  }, [activeConfig, currentTime]);

  // Autos que se deben mostrar en este instante en el HeroSection
  const heroCars = useMemo(() => {
    const cycle = cycles[activeCycleInfo.activeCycleIndex] || cycles[0];
    const cars = cycle?.cars || [];

    // Si aún no hay autos calculados pero initialCatalog tiene algo, fallback de seguridad
    if (cars.length < 3 && Array.isArray(initialCatalog) && initialCatalog.length >= 3) {
      return initialCatalog.slice(0, 5);
    }

    return cars;
  }, [cycles, activeCycleInfo.activeCycleIndex, initialCatalog]);

  // Guardar en legacy localStorage para componentes que lean la clave anterior
  useEffect(() => {
    if (Array.isArray(heroCars) && heroCars.length >= 3) {
      try {
        localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(heroCars));
      } catch {}
    }
  }, [heroCars]);

  // Función para forzar o simular un ciclo en modo de prueba
  const setCycleOverride = useCallback((cycleIndex) => {
    const nextConfig = {
      ...activeConfig,
      cycleOverride: cycleIndex === null || cycleIndex === undefined || cycleIndex === '' ? null : Number(cycleIndex),
    };
    setLocalConfig(nextConfig);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextConfig));
    } catch {}
  }, [activeConfig]);

  return {
    heroCars,
    cycles,
    activeCycleIndex: activeCycleInfo.activeCycleIndex,
    activeCycleInfo,
    config: activeConfig,
    setCycleOverride,
  };
}
