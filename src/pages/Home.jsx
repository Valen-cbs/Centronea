import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

import CatalogSection from '../components/CatalogSection.jsx';
import HeroSection from '../components/HeroSection.jsx';
import { useAutosCatalog } from '../hooks/useAutosCatalog.js';

export default function Home() {
  const location = useLocation();
  const catalogSectionRef = useRef(null);
  const shouldScrollToCatalogRef = useRef(false);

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

  const { autos, loading, error, pagination } = useAutosCatalog(databaseFilters);

  // Featured cars: from admin config (localStorage) or top 3-5 most expensive autos
  const heroCars = useMemo(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('centronea_hero_cars'));
      if (Array.isArray(stored) && stored.length >= 3) {
        const valid = stored.filter((c) => c && c.id && c.marca);
        if (valid.length >= 3) return valid;
      }
    } catch {}
    if (Array.isArray(autos) && autos.length > 0) {
      return autos.slice(0, 5);
    }
    return [];
  }, [autos]);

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

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [filters.query, filters.estado, filters.sortBy]);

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
    setFilters((p) => ({ ...p, estado }));
  }, []);

  const handleSortChange = useCallback((sortBy) => {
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
    <div className="section-shell space-y-8 sm:space-y-12 pb-16">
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
        error={error}
        pagination={pagination}
        onPageChange={handlePageChange}
      />
    </div>
  );
}
