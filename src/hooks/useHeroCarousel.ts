import type { CatalogPage, CatalogVersion, PublicVehicleRow } from '../types/catalog.js';
import type { CarouselConfig } from '../contexts/ConfigContext.jsx';
import { useState, useEffect, useMemo, useRef } from 'react';
import { fetchAutosRows } from '../services/catalogService.js';
import { useConfig } from '../contexts/ConfigContext.jsx';
import { getStoredCatalogVersion, readCatalogSnapshot } from '../lib/catalogCache.js';
import { isCompleteCatalog } from '../lib/catalogQuery.js';
import { isCatalogVersionBehind, latestCatalogVersion } from '../lib/catalogRevision.js';
import { useCatalogRevalidation } from './useCatalogRevalidation.js';
import {
  buildCarouselCycles,
  getActiveCycleInfo,
  DEFAULT_CAROUSEL_CONFIG,
  shuffleCarsByHour,
} from '../lib/carouselRotation.js';

const STORAGE_KEY = 'centronea_carousel_config';
const EMPTY_CARS: PublicVehicleRow[] = [];

function preferCatalog(current: CatalogPage | null, candidate: CatalogPage | null): CatalogPage | null {
  if (!candidate || isCatalogVersionBehind(candidate.version, current?.version)) return current;
  if (!current || isCatalogVersionBehind(current.version, candidate.version) ||
      (!isCompleteCatalog(current) && (isCompleteCatalog(candidate) || candidate.data.length > current.data.length))) return candidate;
  return current;
}

export function useHeroCarousel({ autos = EMPTY_CARS, totalAutos = 0, version, forceUnfiltered = false }: {
  autos?: PublicVehicleRow[]; totalAutos?: number; version?: CatalogVersion | null; forceUnfiltered?: boolean;
} = {}) {
  const { carouselConfig: contextConfig, usdToArsRate, configReady, catalogVersion } = useConfig();
  const expectedVersion = latestCatalogVersion(getStoredCatalogVersion(), catalogVersion);
  const [refreshAttempt, setRefreshAttempt] = useState(0);
  const consumedAttemptRef = useRef(0);
  const { observe } = useCatalogRevalidation(
    () => setRefreshAttempt(attempt => attempt + 1),
    `hero:${expectedVersion ?? ''}`,
  );
  const viewCatalog = useMemo(() => !forceUnfiltered && (autos.length || version != null)
    ? { data: autos, total: totalAutos || autos.length, version } : null, [autos, totalAutos, version, forceUnfiltered]);
  const [catalog, setCatalog] = useState(() => preferCatalog(readCatalogSnapshot(undefined, { allowStale: true }), viewCatalog));
  const topCatalogCars = catalog?.data ?? EMPTY_CARS;
  const catalogComplete = isCompleteCatalog(catalog);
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

  useEffect(() => {
    setCatalog(previous => preferCatalog(previous, viewCatalog));
  }, [viewCatalog]);

  // El catálogo completo permite retirar selecciones vendidas sin confundirlas con una página parcial.
  useEffect(() => {
    if (!configReady) return;
    const retryRequested = consumedAttemptRef.current !== refreshAttempt;
    if (!retryRequested && catalogComplete && !isCatalogVersionBehind(catalog?.version, expectedVersion)) return;
    consumedAttemptRef.current = refreshAttempt;

    let active = true;
    // Si el ciclo activo no es Ciclo 0 o el catalogo actual tiene menos de 20 autos necesarios,
    // cargamos de inmediato (delay 0) para que el carrusel de inicio siempre tenga los 5 autos correctos
    const delay = activeCycleInfo.activeCycleIndex === 0 && topCatalogCars.length >= 5 ? 2000 : 0;
    const timer = setTimeout(async () => {
      try {
        const result = await fetchAutosRows({ pageSize: 100, sortBy: 'price_desc' });
        if (!active) return;
        const minimum = latestCatalogVersion(getStoredCatalogVersion(), expectedVersion, catalog?.version);
        observe(result?.version, minimum);
        if (!isCatalogVersionBehind(result?.version, minimum)) setCatalog(previous => preferCatalog(previous, result));
      } catch (error) {
        console.warn('[useHeroCarousel] No se pudo actualizar el catálogo secundario:', error);
      }
    }, forceUnfiltered ? 0 : delay);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [configReady, forceUnfiltered, topCatalogCars.length, catalogComplete, catalog?.version, activeCycleInfo.activeCycleIndex, expectedVersion, refreshAttempt, observe]);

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
