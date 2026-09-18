import { Suspense, lazy, startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

import CatalogSection from '../components/CatalogSection.jsx';
import { useAutosCatalog } from '../hooks/useAutosCatalog.js';
import { useHeroCarousel } from '../hooks/useHeroCarousel.js';
import { usePageSeo } from '../hooks/usePageSeo.js';

// HeroSection carga Swiper (~100kb). Lo separamos del bundle inicial para
// no bloquear la pintura del catálogo (LCP). Se carga en paralelo.
const HeroSection = lazy(() => import('../components/HeroSection.jsx'));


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
  const catalogSectionRef = useRef(null);
  const shouldScrollToCatalogRef = useRef(false);

  usePageSeo(HOME_SEO);

  const [filters, setFilters] = useState({
    query: '',
    estado: 'Todos',
    sortBy: 'price_desc',
  });
  const [page, setPage] = useState(1);

  const databaseFilters = useMemo(
    () => ({ ...filters, page, pageSize: 12 }),
    [filters, page],
  );

  const { autos, loading, error, pagination, refetch } = useAutosCatalog(databaseFilters);

  // Carrusel dinámico: selección inicial de Miguel + rotación cada 6 horas con los próximos más caros
  const { heroCars } = useHeroCarousel({ autos, totalAutos: pagination.total });

  const scrollToCatalog = useCallback(() => {
    const el = catalogSectionRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - 132;
    window.scrollTo({ top: Math.max(0, top), left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = Math.max(0, top);
    document.body.scrollTop = Math.max(0, top);
  }, []);

  // Hash link smooth scroll (e.g. #catalogo)
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.replace('#', '');
    const tid = window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      shouldScrollToCatalogRef.current = true;
      setPage(target);
      scrollToCatalog();
    },
    [loading, page, pagination.totalPages, scrollToCatalog],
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
      startTransition(() => {
        setPage(1);
        setFilters((p) => ({ ...p, query: next }));
      });
    },
    [filters.query, scrollToCatalog],
  );

  const handleEstadoChange = useCallback((estado) => {
    setPage(1);
    setFilters((p) => ({ ...p, estado }));
  }, []);

  const handleSortChange = useCallback((sortBy) => {
    setPage(1);
    setFilters((p) => ({ ...p, sortBy }));
  }, []);

  const handleResetFilters = useCallback(() => {
    startTransition(() => {
      setFilters({
        query: '',
        estado: 'Todos',
        sortBy: 'price_desc',
      });
      setPage(1);
    });
  }, []);

  return (
    <div className="section-shell space-y-8 sm:space-y-12">
      <Suspense fallback={
        <div className="w-full h-[280px] xs:h-[320px] sm:h-[400px] md:h-[460px] lg:h-[500px] rounded-2xl sm:rounded-3xl bg-slate-100 dark:bg-dm-900 animate-pulse" />
      }>
        <HeroSection
          heroCars={heroCars}
          searchQuery={filters.query}
          onSearch={handleSearch}
        />
      </Suspense>

      <CatalogSection
        ref={catalogSectionRef}
        filters={filters}
        onEstadoChange={handleEstadoChange}
        onSortChange={handleSortChange}
        onResetFilters={handleResetFilters}
        autos={autos}
        loading={loading}
        error={error}
        onRetry={refetch}
        pagination={pagination}
        onPageChange={handlePageChange}
      />
    </div>
  );
}
