import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';

import CatalogSection from '../components/CatalogSection.jsx';
import { useAutosCatalog } from '../hooks/useAutosCatalog.js';
import { useHeroCarousel } from '../hooks/useHeroCarousel.js';
import { usePageSeo } from '../hooks/usePageSeo.js';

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
    telephone: '+5493624000000',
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

export default function Home() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const catalogSectionRef = useRef(null);
  const shouldScrollToCatalogRef = useRef(false);

  usePageSeo(HOME_SEO);

  const initialQuery = searchParams.get('q') || searchParams.get('query') || '';
  const initialEstado = searchParams.get('estado') || 'Todos';
  const initialSortBy = searchParams.get('sortBy') || 'price_desc';
  const initialPage = Math.max(1, parseInt(searchParams.get('page') || '1', 10));

  const [filters, setFilters] = useState(() => ({
    query: initialQuery,
    estado: initialEstado,
    sortBy: initialSortBy,
  }));
  const [page, setPage] = useState(initialPage);

  // Sincronizar hacia atrás/adelante en el historial del navegador
  useEffect(() => {
    const q = searchParams.get('q') || searchParams.get('query') || '';
    const est = searchParams.get('estado') || 'Todos';
    const sort = searchParams.get('sortBy') || 'price_desc';
    const p = Math.max(1, parseInt(searchParams.get('page') || '1', 10));

    setFilters((prev) => {
      if (prev.query === q && prev.estado === est && prev.sortBy === sort) return prev;
      return { query: q, estado: est, sortBy: sort };
    });
    setPage((prev) => (prev === p ? prev : p));
  }, [searchParams]);

  const updateUrlParams = useCallback(
    (nextFilters, nextPage) => {
      const params = new URLSearchParams();
      if (nextFilters.query?.trim()) params.set('q', nextFilters.query.trim());
      if (nextFilters.estado && nextFilters.estado !== 'Todos') params.set('estado', nextFilters.estado);
      if (nextFilters.sortBy && nextFilters.sortBy !== 'price_desc') params.set('sortBy', nextFilters.sortBy);
      if (nextPage && nextPage > 1) params.set('page', String(nextPage));

      setSearchParams(params, { replace: true });
    },
    [setSearchParams],
  );

  const databaseFilters = useMemo(
    () => ({ ...filters, page, pageSize: 12 }),
    [filters, page],
  );

  const { autos, loading, isNavigating, error, pagination, refetch } = useAutosCatalog(databaseFilters);

  // Carrusel dinámico: selección inicial de Miguel + rotación cada 6 horas con los próximos más caros
  const { heroCars } = useHeroCarousel({ autos, totalAutos: pagination.total });

  // Precarga silenciosa en tiempo ocioso del bundle de detalle para transiciones a 0ms
  useEffect(() => {
    const idleCallback = window.requestIdleCallback || ((cb) => setTimeout(cb, 1000));
    const cancelCallback = window.cancelIdleCallback || clearTimeout;
    const handle = idleCallback(() => {
      import('./CarDetail.jsx');
    });
    return () => cancelCallback(handle);
  }, []);

  const scrollToCatalog = useCallback(() => {
    const el = catalogSectionRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 132;
    window.scrollTo({ top: Math.max(0, top), left: 0, behavior: 'auto' });
  }, []);

  // Hash link smooth scroll (e.g. #catalogo)
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.replace('#', '');
    const tid = window.setTimeout(() => {
      const target = document.getElementById(id);
      if (!target) return;
      // scrollIntoView no permite compensar el header fijo; calculamos el offset manualmente
      const top = target.getBoundingClientRect().top + window.scrollY - 96;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }, 120);
    return () => window.clearTimeout(tid);
  }, [location.hash, loading]);

  // Auto-scroll to catalog on page change or search submission
  useEffect(() => {
    if (!shouldScrollToCatalogRef.current || loading || pagination.page !== page) return;
    const tid = window.setTimeout(() => {
      window.requestAnimationFrame(() => {
        scrollToCatalog();
        shouldScrollToCatalogRef.current = false;
      });
    }, 0);
    return () => window.clearTimeout(tid);
  }, [loading, page, pagination.page, scrollToCatalog]);

  const handlePageChange = useCallback(
    (nextPage) => {
      const target = Math.min(Math.max(nextPage, 1), pagination.totalPages);
      if (loading || target === page) return;
      setPage(target);
      updateUrlParams(filters, target);
      scrollToCatalog();
    },
    [filters, loading, page, pagination.totalPages, scrollToCatalog, updateUrlParams],
  );

  const handleSearch = useCallback(
    (query) => {
      const next = query.trim();
      if (next === filters.query) {
        shouldScrollToCatalogRef.current = false;
        window.requestAnimationFrame(scrollToCatalog);
        return;
      }
      shouldScrollToCatalogRef.current = true;
      const updated = { ...filters, query: next };
      startTransition(() => {
        setPage(1);
        setFilters(updated);
      });
      updateUrlParams(updated, 1);
    },
    [filters, scrollToCatalog, updateUrlParams],
  );

  const handleEstadoChange = useCallback(
    (estado) => {
      const updated = { ...filters, estado };
      setPage(1);
      setFilters(updated);
      updateUrlParams(updated, 1);
    },
    [filters, updateUrlParams],
  );

  const handleSortChange = useCallback(
    (sortBy) => {
      const updated = { ...filters, sortBy };
      setPage(1);
      setFilters(updated);
      updateUrlParams(updated, 1);
    },
    [filters, updateUrlParams],
  );

  const handleResetFilters = useCallback(() => {
    const reset = {
      query: '',
      estado: 'Todos',
      sortBy: 'price_desc',
    };
    startTransition(() => {
      setFilters(reset);
      setPage(1);
    });
    updateUrlParams(reset, 1);
  }, [updateUrlParams]);

  return (
    <div className="section-shell space-y-3.5 sm:space-y-6">
      <HeroSection
        heroCars={heroCars}
        searchQuery={filters.query}
        onSearch={handleSearch}
      />

      <CatalogSection
        ref={catalogSectionRef}
        filters={filters}
        onEstadoChange={handleEstadoChange}
        onSortChange={handleSortChange}
        onResetFilters={handleResetFilters}
        autos={autos}
        loading={loading}
        isNavigating={isNavigating}
        error={error}
        onRetry={refetch}
        pagination={pagination}
        onPageChange={handlePageChange}
      />
    </div>
  );
}
