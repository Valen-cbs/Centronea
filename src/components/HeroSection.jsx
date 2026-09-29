import { Suspense, lazy } from 'react';
import SearchBar from './SearchBar.jsx';
import heroImage from '../assets/hero-car.webp';

import HeroSlide from './HeroSlide.jsx';

const HeroCarousel = lazy(() => import('./HeroCarousel.jsx'));

export default function HeroSection({ heroCars = [], searchQuery = '', onSearch }) {
  const hasHeroCars = Array.isArray(heroCars) && heroCars.length >= 3;

  return (
    <section>
      <div className="relative overflow-hidden rounded-[22px] border border-white bg-white sm:rounded-[28px] dark:border-transparent dark:bg-[#090b0f] dark:shadow-xl dark:shadow-black/40 lg:h-[420px] xl:h-[460px] 2xl:h-[500px]">
        <div className="grid h-full grid-cols-1 lg:grid-cols-[34%_66%]">
          <div className="hero-brand-panel relative isolate flex items-center overflow-hidden px-3 py-3 min-[390px]:px-4 sm:px-8 sm:py-6 lg:px-8 xl:px-10">
            <div className="relative z-10 flex w-full items-center justify-between gap-2 lg:block">
              <h1 className="min-w-0 shrink-0 text-[1.22rem] font-extrabold leading-[1.02] tracking-tight text-slate-950 min-[390px]:text-[1.45rem] sm:text-4xl lg:text-[2.7rem] xl:text-[3.1rem] 2xl:text-[3.5rem] dark:text-white">
                <span className="block">Centronea</span>
                <span className="hero-gold-text block">Automotores</span>
              </h1>
              <div className="my-4 hidden h-0.5 w-8 rounded-full bg-accent-500 lg:block" aria-hidden="true" />
              <p className="max-w-[105px] text-right text-[10px] leading-tight text-slate-700 min-[390px]:max-w-[125px] min-[390px]:text-xs sm:max-w-[200px] sm:text-lg lg:max-w-sm lg:text-left lg:text-lg xl:text-xl dark:text-slate-200">
                Encontrá tu <span className="font-semibold text-amber-700 dark:text-accent-300">próximo auto</span>
              </p>
            </div>
          </div>

          <div className="relative min-w-0 h-[clamp(230px,35dvh,310px)] overflow-hidden border-t border-slate-100 bg-slate-900 sm:h-[380px] lg:h-full lg:border-l lg:border-t-0 dark:border-transparent">
            {hasHeroCars ? (
              <Suspense fallback={<HeroSlide car={heroCars[0]} priority />}>
                <HeroCarousel cars={heroCars} />
              </Suspense>
            ) : heroCars.length > 0 ? (
              <HeroSlide car={heroCars[0]} priority />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 via-slate-950 to-amber-950/50 p-6">
                <img src={heroImage} alt="" width="180" height="57" className="w-32 sm:w-40 opacity-80" />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Barra de búsqueda en posición fija y estable */}
      <div className="mt-2 sm:mt-6 max-w-2xl xl:max-w-3xl 2xl:max-w-4xl mx-auto">
        <div className="glass-panel p-1 sm:p-3">
          <SearchBar value={searchQuery} onSearch={onSearch} enableVoice />
        </div>
      </div>
    </section>
  );
}
