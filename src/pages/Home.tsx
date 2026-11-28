import { useConfig } from '../contexts/ConfigContext.jsx';
import { MIX_CONFIG_KEY, readCatalogMix } from '../../shared/catalogMix.js';
import type { CatalogFilters } from '../types/catalog.js';
import { DEFAULT_PAGE_SIZE, MIGUEL_WHATSAPP_PHONE } from '../../shared/constants.js';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';

import { catalogPosition, rememberCatalogPosition } from '../lib/catalogNavigation.js';
import CatalogSection from '../components/CatalogSection.jsx';
import SearchBar from '../components/SearchBar.jsx';
import VehicleTypeFilters from '../components/VehicleTypeFilters.jsx';
import { useAutosCatalog } from '../hooks/useAutosCatalog.js';
import { useHeroCarousel } from '../hooks/useHeroCarousel.js';
import { usePageSeo } from '../hooks/usePageSeo.js';
import { isVehicleType } from '../../shared/vehicleTypes.js';
import { parsePositiveInteger } from '../lib/carNormalizer.js';
import { scrollToSection } from '../lib/sectionNavigation.js';
import { CATALOG_ROTATION_SORT, DEFAULT_CATALOG_FILTERS, hasActiveCatalogFilters } from '../lib/catalogFilters.js';

import HeroSection from '../components/HeroSection.jsx';

const HOME_SEO = {
  title: 'Centronea - Autos Nuevos y Usados',
  description:
    'Centronea, catálogo de venta de autos nuevos y usados seleccionados en Resistencia, Chaco. Encontrá tu próximo vehículo con financiación y toma de permuta.',
  canonicalUrl: 'https://centronea.com/',
  ogImage: 'https://centronea.com/og-image.webp',
  schemaData: {
    '@context': 'https://schema.org',
    '@type': 'AutoDealer',
    name: 'Centronea Automotores',
    image: 'https://centronea.com/og-image.webp',
    url: 'https://centronea.com',
    telephone: `+${MIGUEL_WHATSAPP_PHONE}`,
    description:
      'Catálogo de venta de autos nuevos y usados seleccionados en Resistencia, Chaco. Financiación prendaria y toma de usados.',
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Resistencia',
      addressRegion: 'Chaco',
      addressCountry: 'AR',
    },
  },
};

const PUBLIC_SORT_OPTIONS = new Set(['price_desc', 'price_asc']);
const readPublicSort = (sort: string | null) =>
  sort && PUBLIC_SORT_OPTIONS.has(sort) ? sort : DEFAULT_CATALOG_FILTERS.sortBy;

// La ficha comparte este turno al volver al catálogo en la misma pestaña.
let catalogVisitTime = Date.now();

export default function Home() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const catalogSectionRef = useRef<HTMLElement>(null);

  usePageSeo(HOME_SEO);

  const initialQuery = searchParams.get('q') || searchParams.get('query') || '';
  const initialEstado = searchParams.get('estado') || DEFAULT_CATALOG_FILTERS.estado;
  const requestedType = searchParams.get('tipo');
  const initialTipo = isVehicleType(requestedType) ? requestedType : '';
  const initialSortBy = readPublicSort(searchParams.get('sortBy'));
  const initialPage = parsePositiveInteger(searchParams.get('page'), 1, 100000);

  const [filters, setFilters] = useState<CatalogFilters>(() => ({
    query: initialQuery,
    estado: initialEstado,
    tipo_vehiculo: initialTipo,
    sortBy: initialSortBy,
  }));
  const [page, setPage] = useState(initialPage);

  // Sincronizar hacia atrás/adelante en el historial del navegador
  useEffect(() => {
    const q = searchParams.get('q') || searchParams.get('query') || '';
    const est = searchParams.get('estado') || DEFAULT_CATALOG_FILTERS.estado;
    const requestedType = searchParams.get('tipo');
    const tipo = isVehicleType(requestedType) ? requestedType : '';
    const sort = readPublicSort(searchParams.get('sortBy'));
    const p = parsePositiveInteger(searchParams.get('page'), 1, 100000);

    setFilters((prev) => {
      if (prev.query === q && prev.estado === est && prev.tipo_vehiculo === tipo && prev.sortBy === sort) return prev;
      return { query: q, estado: est, tipo_vehiculo: tipo, sortBy: sort };
    });
    setPage((prev) => (prev === p ? prev : p));
  }, [searchParams]);

  const updateUrlParams = useCallback(
    (nextFilters: CatalogFilters, nextPage: number) => {
      const params = new URLSearchParams();
      if (nextFilters.query?.trim()) params.set('q', nextFilters.query.trim());
      if (nextFilters.estado && nextFilters.estado !== DEFAULT_CATALOG_FILTERS.estado) params.set('estado', nextFilters.estado);
      if (nextFilters.tipo_vehiculo) params.set('tipo', nextFilters.tipo_vehiculo);
      if (nextFilters.sortBy && nextFilters.sortBy !== DEFAULT_CATALOG_FILTERS.sortBy) params.set('sortBy', nextFilters.sortBy);
      if (nextPage && nextPage > 1) params.set('page', String(nextPage));

      setSearchParams(params, { replace: true });
    },
    [setSearchParams],
  );

  const { configMap } = useConfig();
  const mix = readCatalogMix(configMap?.[MIX_CONFIG_KEY]);
  const intervalMs = mix.hours * 3_600_000;
  const [visitTime, setVisitTime] = useState(() => catalogVisitTime);
  useEffect(() => {
    if (page !== 1 || filters.sortBy !== CATALOG_ROTATION_SORT) return;
    let timer: number;
    const refresh = () => {
      catalogVisitTime = Date.now();
      setVisitTime(catalogVisitTime);
      timer = window.setTimeout(refresh, intervalMs - catalogVisitTime % intervalMs);
    };
    refresh();
    return () => window.clearTimeout(timer);
  }, [page, filters.sortBy, intervalMs]);
  const period = Math.floor(visitTime / intervalMs);
  const rotation = useMemo(() => filters.sortBy === CATALOG_ROTATION_SORT ? { period, economySlots: mix.economySlots } : undefined,
    [filters.sortBy, period, mix.economySlots]);
  const databaseFilters = useMemo(
    () => ({ ...filters, rotation, page, pageSize: DEFAULT_PAGE_SIZE }),
    [filters, rotation, page],
  );

  const { autos, dataVersion, loading, isNavigating, error, pagination, refetch } = useAutosCatalog(databaseFilters);

  const pageOutOfRange = !loading && !isNavigating && !error &&
    pagination.page === page && page > pagination.totalPages;
  useEffect(() => {
    if (!pageOutOfRange) return;
    setPage(pagination.totalPages);
    updateUrlParams(filters, pagination.totalPages);
  }, [pageOutOfRange, pagination.totalPages, filters, updateUrlParams]);

  // Carrusel dinámico: selección inicial de Miguel + rotación cada 6 horas con los próximos más caros
  const heroNeedsUnfiltered = page !== 1 || hasActiveCatalogFilters(filters);
  const useCatalogForHero = !heroNeedsUnfiltered && !isNavigating && !error;
  const { heroCars } = useHeroCarousel({
    autos: useCatalogForHero ? autos : undefined,
    totalAutos: useCatalogForHero ? pagination.total : 0,
    version: useCatalogForHero ? dataVersion : undefined,
    forceUnfiltered: heroNeedsUnfiltered,
  });

  const scrollToCatalog = useCallback((options: Parameters<typeof scrollToSection>[1] = {}) => {
    scrollToSection('catalogo', options);
  }, []);

  const [returnPosition] = useState(() => ({ key: location.key, top: catalogPosition(location.key) }));
  const restoring = returnPosition.key === location.key && returnPosition.top !== undefined;
  useLayoutEffect(() => {
    if (restoring && !loading) window.scrollTo({ top: returnPosition.top, behavior: 'instant' });
  }, [restoring, returnPosition, loading]);

  // Hash link smooth scroll (e.g. #catalogo)
  useEffect(() => {
    if (!location.hash || restoring) return;
    const id = location.hash.replace('#', '');
    const tid = window.setTimeout(() => {
      scrollToSection(id);
    }, 120);
    return () => window.clearTimeout(tid);
  }, [location.hash, loading, restoring]);

  const handlePageChange = useCallback(
    (nextPage: number) => {
      const target = Math.min(Math.max(nextPage, 1), pagination.totalPages);
      if (loading || target === page) return;
      setPage(target);
      updateUrlParams(filters, target);
      scrollToCatalog({ behavior: 'auto' });
    },
    [filters, loading, page, pagination.totalPages, scrollToCatalog, updateUrlParams],
  );

  // Cada aplicación de filtros es una navegación explícita al catálogo.
  // Mantener este punto único para búsqueda, tipo, estado, orden y restablecer.
  const applyCatalogFilters = useCallback((updated: CatalogFilters) => {
    setPage(1);
    setFilters(updated);
    updateUrlParams(updated, 1);
    window.requestAnimationFrame(() => scrollToCatalog());
  }, [scrollToCatalog, updateUrlParams]);

  const handleSearch = useCallback(
    (query: string) => {
      const next = query.trim();
      if (next === filters.query) window.requestAnimationFrame(() => scrollToCatalog());
      else applyCatalogFilters({ ...filters, query: next });
    },
    [filters, applyCatalogFilters, scrollToCatalog],
  );

  const handleEstadoChange = useCallback(
    (estado: string) => applyCatalogFilters({ ...filters, estado }),
    [filters, applyCatalogFilters],
  );
  const handleTipoChange = useCallback(
    (tipo_vehiculo: string) => applyCatalogFilters({ ...filters, tipo_vehiculo }),
    [filters, applyCatalogFilters],
  );
  const handleSortChange = useCallback(
    (sortBy: string) => applyCatalogFilters({ ...filters, sortBy }),
    [filters, applyCatalogFilters],
  );
  const handleResetFilters = useCallback(() => {
    applyCatalogFilters(DEFAULT_CATALOG_FILTERS);
  }, [applyCatalogFilters]);

  return (
    <div className="space-y-2.5 sm:space-y-5" onClickCapture={event => {
      if (!event.defaultPrevented && event.target instanceof Element && event.target.closest('a[href^="/auto/"]')) {
        rememberCatalogPosition(location.key);
      }
    }}>
      <div className="section-shell landing-desktop-wide">
        <HeroSection
          heroCars={heroCars}
        />
      </div>

      <div className="section-shell landing-desktop-wide space-y-2.5 sm:space-y-5 lg:grid lg:grid-cols-2 lg:items-center lg:gap-6 lg:space-y-0">
        <SearchBar value={filters.query} onSearch={handleSearch} enableVoice />
        <VehicleTypeFilters value={filters.tipo_vehiculo} onChange={handleTipoChange} />
      </div>

      <div className="section-shell catalog-desktop-wide">
        <CatalogSection
          ref={catalogSectionRef}
          filters={filters}
          onEstadoChange={handleEstadoChange}
          onSortChange={handleSortChange}
          onResetFilters={handleResetFilters}
          autos={autos}
          loading={loading || pageOutOfRange}
          isNavigating={isNavigating}
          error={error}
          onRetry={refetch}
          pagination={pagination}
          onPageChange={handlePageChange}
        />
      </div>
    </div>
  );
}
