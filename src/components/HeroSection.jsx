import { Suspense, lazy } from 'react';
import SearchBar from './SearchBar.jsx';
import heroImage from '../assets/hero-car.webp';

import HeroSlide from './HeroSlide.jsx';

const HeroCarousel = lazy(() => import('./HeroCarousel.jsx'));

export default function HeroSection({ heroCars = [], searchQuery = '', onSearch }) {
  const hasHeroCars = Array.isArray(heroCars) && heroCars.length >= 3;

  return (
    <section>
      {/* Contenedor cinematográfico con altura idéntica en carga y renderizado (CLS = 0) */}
      <div className="relative w-full h-[280px] xs:h-[320px] sm:h-[400px] md:h-[460px] lg:h-[500px] rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-slate-200/80 dark:border-white/10 bg-slate-950">
        {hasHeroCars ? (
          <Suspense fallback={<HeroSlide car={heroCars[0]} priority />}>
            <HeroCarousel cars={heroCars} />
          </Suspense>
        ) : heroCars.length > 0 ? (
          <HeroSlide car={heroCars[0]} priority />
        ) : (
          /* Estado de carga / Fallback con la misma altura exacta para eliminar saltos de pantalla (CLS) */
          <div className="relative h-full w-full flex flex-col items-center justify-center p-6 text-center">
            <div className="absolute inset-0 bg-gradient-to-b from-slate-900/90 to-slate-950" />
            <div className="relative z-10 flex flex-col items-center space-y-3 sm:space-y-4 max-w-xl mx-auto">
              <div className="h-12 w-28 sm:h-16 sm:w-36 flex items-center justify-center">
                <img
                  src={heroImage}
                  alt="Centronea Automotores"
                  width="180"
                  height="57"
                  className="h-full w-full object-contain opacity-85"
                />
              </div>
              <h1 className="font-['Fraunces'] text-2xl sm:text-4xl font-bold text-white tracking-tight">
                Catálogo de Autos
              </h1>
              <p className="text-xs sm:text-sm md:text-base text-slate-300 max-w-md">
                Encontrá tu próximo vehículo con la mayor confianza y respaldo institucional.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Barra de búsqueda en posición fija y estable */}
      <div className="mt-4 sm:mt-6 max-w-2xl mx-auto">
        <div className="glass-panel p-2.5 sm:p-4">
          <SearchBar value={searchQuery} onSearch={onSearch} enableVoice />
        </div>
      </div>
    </section>
  );
}
