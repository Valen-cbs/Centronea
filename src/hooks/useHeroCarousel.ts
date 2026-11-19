import type { PublicVehicleRow } from '../types/catalog.js';
import type { CarouselConfig } from '../contexts/ConfigContext.jsx';
import { useState, useEffect, useMemo, useRef } from 'react';
import { fetchAutosRows } from '../services/catalogService.js';
import { useConfig } from '../contexts/ConfigContext.jsx';
import { readCatalogSnapshot } from '../lib/catalogCache.js';
import { isCatalogVersionBehind } from '../lib/catalogRevision.js';
import { useCatalogRevalidation } from './useCatalogRevalidation.js';
import {
  buildCarouselCycles,
  getActiveCycleInfo,
  DEFAULT_CAROUSEL_CONFIG,
  shuffleCarsByHour,
} from '../lib/carouselRotation.js';

const STORAGE_KEY = 'centronea_carousel_config';
export function useHeroCarousel({ autos: initialCatalog = [], totalAutos = 0, forceUnfiltered = false }: { autos?: PublicVehicleRow[]; totalAutos?: number; forceUnfiltered?: boolean } = {}) {
  const { carouselConfig: contextConfig, usdToArsRate, configReady, catalogVersion } = useConfig();
  const loadedVersionRef = useRef(catalogVersion);
  const catalogTotalRef = useRef<number | null>(null);
  const [refreshAttempt, setRefreshAttempt] = useState(0);
  const consumedAttemptRef = useRef(0);
  const { observe, reset } = useCatalogRevalidation(
    () => setRefreshAttempt(attempt => attempt + 1),
    `hero:${catalogVersion ?? ''}`,
  );
  
  const [topCatalogCars, setTopCatalogCars] = useState(() => {
    if (Array.isArray(initialCatalog) && initialCatalog.length >= 20) return initialCatalog;
    const snap = readCatalogSnapshot()?.data;
    if (Array.isArray(snap) && snap.length > 0) return snap;
    return Array.isArray(initialCatalog) ? initialCatalog : [];
  });
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [localConfig] = useState<CarouselConfig | null>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) return JSON.parse(stored);
    } catch {}
    return DEFAULT_CAROUSEL_CONFIG;
  });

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

  // El catálogo completo permite retirar selecciones vendidas sin confundirlas con una página parcial.
  useEffect(() => {
    if (!configReady) return;
    const versionChanged = isCatalogVersionBehind(loadedVersionRef.current, catalogVersion);
    const knownTotal = catalogTotalRef.current ?? (!forceUnfiltered && totalAutos > 0 ? totalAutos : null);
    const retryRequested = consumedAttemptRef.current !== refreshAttempt;
    if (!retryRequested && !versionChanged && (knownTotal === null ? topCatalogCars.length >= 25 : topCatalogCars.length >= knownTotal)) return;
    consumedAttemptRef.current = refreshAttempt;

    let active = true;
    // Si el ciclo activo no es Ciclo 0 o el catalogo actual tiene menos de 20 autos necesarios,
    // cargamos de inmediato (delay 0) para que el carrusel de inicio siempre tenga los 5 autos correctos
    const delay = activeCycleInfo.activeCycleIndex === 0 && topCatalogCars.length >= 5 ? 2000 : 0;
    const timer = setTimeout(async () => {
      try {
        const result = await fetchAutosRows({ pageSize: 100, sortBy: 'price_desc' });
        if (active && Array.isArray(result?.data)) {
          const expectedVersion = isCatalogVersionBehind(catalogVersion, loadedVersionRef.current)
            ? loadedVersionRef.current : catalogVersion;
          if (isCatalogVersionBehind(result.version, expectedVersion)) {
            observe(result.version, expectedVersion);
            return;
          }
          reset();
          loadedVersionRef.current = result.version ?? null;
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
  }, [configReady, forceUnfiltered, topCatalogCars.length, totalAutos, activeCycleInfo.activeCycleIndex, catalogVersion, refreshAttempt, observe, reset]);

  // Construir los 4 ciclos dinámicos
  const knownCatalogTotal = catalogTotalRef.current ?? (!forceUnfiltered && totalAutos > 0 ? totalAutos : null);
  const catalogComplete = knownCatalogTotal !== null && topCatalogCars.length >= knownCatalogTotal;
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
      catalogComplete,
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
    catalogComplete,
  ]);

  // Hora actual en bucket para rotación determinista estable durante los 60 minutos
  const currentHour = Math.floor(currentTime / (3600 * 1000));

  // Autos que se deben mostrar en este instante en el HeroSection (rotados pseudo-aleatoriamente por hora)
  const heroCars = useMemo(() => {
    const cycle = cycles[activeCycleInfo.activeCycleIndex] || cycles[0];
    const cars = cycle?.cars || [];

    return shuffleCarsByHour(cars, currentHour * 3600 * 1000);
  }, [cycles, activeCycleInfo.activeCycleIndex, currentHour]);

  return {
    heroCars,
    cycles,
    activeCycleIndex: activeCycleInfo.activeCycleIndex,
    activeCycleInfo,
    config: activeConfig,
  };
}
