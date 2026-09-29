import { useState, useEffect, useMemo, useCallback } from 'react';
import { fetchAutosRows } from '../services/catalogService.js';
import { useConfig } from '../contexts/ConfigContext.jsx';
import {
  buildCarouselCycles,
  getActiveCycleInfo,
  DEFAULT_CAROUSEL_CONFIG,
  shuffleCarsByHour,
} from '../lib/carouselRotation.js';

const STORAGE_KEY = 'centronea_carousel_config';
const LEGACY_STORAGE_KEY = 'centronea_hero_cars';
export function useHeroCarousel({ autos: initialCatalog = [], totalAutos = 0, forceUnfiltered = false } = {}) {
  const { carouselConfig: contextConfig, usdToArsRate, configReady } = useConfig();
  
  const [topCatalogCars, setTopCatalogCars] = useState(() => initialCatalog);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [localConfig, setLocalConfig] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) return JSON.parse(stored);
    } catch {}
    return DEFAULT_CAROUSEL_CONFIG;
  });

  // Sincronizar catálogo inicial tan pronto useAutosCatalog lo entregue
  useEffect(() => {
    if (Array.isArray(initialCatalog) && initialCatalog.length > 0) {
      setTopCatalogCars((prev) => (prev.length === 0 ? initialCatalog : prev));
    }
  }, [initialCatalog]);

  // Carga diferida en tiempo ocioso para ciclos secundarios, sin saturar el inicio de la app
  useEffect(() => {
    if (!configReady) return;
    if (topCatalogCars.length >= 6 || (totalAutos > 0 && topCatalogCars.length >= totalAutos)) return;

    let active = true;
    const timer = setTimeout(async () => {
      try {
        const result = await fetchAutosRows({ pageSize: 6, sortBy: 'price_desc' });
        if (active && result?.data && result.data.length > 0) {
          setTopCatalogCars(result.data);
        }
      } catch (error) {
        console.warn('[useHeroCarousel] No se pudo actualizar el catálogo secundario:', error);
      }
    }, forceUnfiltered ? 0 : 4500);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [configReady, forceUnfiltered, topCatalogCars.length, totalAutos]);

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
      cycle1Cars: activeConfig.cycle1Cars,
      cycle2Cars: activeConfig.cycle2Cars,
      cycle3Cars: activeConfig.cycle3Cars,
      maxCycles: activeConfig.maxCycles || 4,
      carsPerCycle: activeConfig.carsPerCycle || 5,
      rate: usdToArsRate,
    });
  }, [
    topCatalogCars,
    activeConfig.initialCars,
    activeConfig.cycle1Cars,
    activeConfig.cycle2Cars,
    activeConfig.cycle3Cars,
    activeConfig.maxCycles,
    activeConfig.carsPerCycle,
    usdToArsRate,
  ]);

  // Información del ciclo activo actualmente
  const activeCycleInfo = useMemo(() => {
    return getActiveCycleInfo({
      savedAt: activeConfig.savedAt,
      intervalHours: activeConfig.intervalHours || 6,
      resetHours: activeConfig.resetHours || 24,
      maxCycles: activeConfig.maxCycles || 4,
      cycleOverride: activeConfig.cycleOverride,
      cycle1Cars: activeConfig.cycle1Cars,
      cycle2Cars: activeConfig.cycle2Cars,
      cycle3Cars: activeConfig.cycle3Cars,
      now: currentTime,
    });
  }, [activeConfig, currentTime]);

  // Hora actual en bucket para rotación determinista estable durante los 60 minutos
  const currentHour = Math.floor(currentTime / (3600 * 1000));

  // Autos que se deben mostrar en este instante en el HeroSection (rotados pseudo-aleatoriamente por hora)
  const heroCars = useMemo(() => {
    const cycle = cycles[activeCycleInfo.activeCycleIndex] || cycles[0];
    const cars = cycle?.cars || [];

    // Si aún no hay autos calculados pero initialCatalog tiene algo, fallback de seguridad
    const effectiveCars =
      cars.length < 3 && Array.isArray(initialCatalog) && initialCatalog.length >= 3
        ? initialCatalog.slice(0, 5)
        : cars;

    return shuffleCarsByHour(effectiveCars, currentTime);
  }, [cycles, activeCycleInfo.activeCycleIndex, initialCatalog, currentHour]);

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
