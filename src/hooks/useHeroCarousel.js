import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { fetchAutosRows } from '../services/catalogService.js';
import { useConfig } from '../contexts/ConfigContext.jsx';
import { readCatalogSnapshot } from '../lib/catalogCache.js';
import {
  buildCarouselCycles,
  getActiveCycleInfo,
  DEFAULT_CAROUSEL_CONFIG,
  shuffleCarsByHour,
} from '../lib/carouselRotation.js';

const STORAGE_KEY = 'centronea_carousel_config';
export function useHeroCarousel({ autos: initialCatalog = [], totalAutos = 0, forceUnfiltered = false } = {}) {
  const { carouselConfig: contextConfig, usdToArsRate, configReady, catalogVersion } = useConfig();
  const loadedVersionRef = useRef(catalogVersion);
  const catalogTotalRef = useRef(null);
  
  const [topCatalogCars, setTopCatalogCars] = useState(() => {
    if (Array.isArray(initialCatalog) && initialCatalog.length >= 20) return initialCatalog;
    const snap = readCatalogSnapshot()?.data;
    if (Array.isArray(snap) && snap.length > 0) return snap;
    return Array.isArray(initialCatalog) ? initialCatalog : [];
  });
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [localConfig, setLocalConfig] = useState(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) return JSON.parse(stored);
    } catch {}
    return DEFAULT_CAROUSEL_CONFIG;
  });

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

  // Información del ciclo activo actualmente
  const activeCycleInfo = useMemo(() => {
    return getActiveCycleInfo({
      savedAt: activeConfig.savedAt,
      cycleOverride: activeConfig.cycleOverride,
      now: currentTime,
    });
  }, [activeConfig, currentTime]);

  // Sincronizar catálogo inicial tan pronto useAutosCatalog lo entregue
  useEffect(() => {
    if (Array.isArray(initialCatalog) && initialCatalog.length > 0) {
      setTopCatalogCars((prev) => (prev.length <= initialCatalog.length || (totalAutos > 0 && totalAutos < prev.length) ? initialCatalog : prev));
    }
  }, [initialCatalog, totalAutos]);

  // Carga diferida en tiempo ocioso para ciclos secundarios, garantizando 25-30 autos para los 4 ciclos
  useEffect(() => {
    if (!configReady) return;
    const versionChanged = loadedVersionRef.current !== catalogVersion;
    const knownTotal = catalogTotalRef.current ?? (totalAutos > 0 ? totalAutos : null);
    if (!versionChanged && (topCatalogCars.length >= 25 || (knownTotal !== null && topCatalogCars.length >= knownTotal))) return;

    let active = true;
    // Si el ciclo activo no es Ciclo 0 o el catalogo actual tiene menos de 20 autos necesarios,
    // cargamos de inmediato (delay 0) para que el carrusel de inicio siempre tenga los 5 autos correctos
    const delay = activeCycleInfo.activeCycleIndex === 0 && topCatalogCars.length >= 5 ? 2000 : 0;
    const timer = setTimeout(async () => {
      try {
        const result = await fetchAutosRows({ pageSize: 30, sortBy: 'price_desc' });
        if (active && Array.isArray(result?.data)) {
          loadedVersionRef.current = catalogVersion;
          catalogTotalRef.current = Number.isFinite(result.total) ? result.total : null;
          setTopCatalogCars(result.data);
        }
      } catch (error) {
        console.warn('[useHeroCarousel] No se pudo actualizar el catálogo secundario:', error);
      }
    }, forceUnfiltered ? 0 : delay);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [configReady, forceUnfiltered, topCatalogCars.length, totalAutos, activeCycleInfo.activeCycleIndex, catalogVersion]);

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

  // Hora actual en bucket para rotación determinista estable durante los 60 minutos
  const currentHour = Math.floor(currentTime / (3600 * 1000));

  // Autos que se deben mostrar en este instante en el HeroSection (rotados pseudo-aleatoriamente por hora)
  const heroCars = useMemo(() => {
    const cycle = cycles[activeCycleInfo.activeCycleIndex] || cycles[0];
    const cars = cycle?.cars || [];

    return shuffleCarsByHour(cars, currentHour * 3600 * 1000);
  }, [cycles, activeCycleInfo.activeCycleIndex, currentHour]);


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
