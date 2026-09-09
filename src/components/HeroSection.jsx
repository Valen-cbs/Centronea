import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';

import SearchBar from './SearchBar.jsx';
import heroImage from '../assets/hero-car.webp';

export default function HeroSection({ heroCars = [], searchQuery = '', onSearch }) {
  const navigate = useNavigate();
  const hasHeroCars = useMemo(() => Array.isArray(heroCars) && heroCars.length >= 3, [heroCars]);

  return (
    <section>
      {/* Contenedor cinematográfico con altura idéntica en carga y renderizado (CLS = 0) */}
      <div className="relative w-full h-[280px] xs:h-[320px] sm:h-[400px] md:h-[460px] lg:h-[500px] rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-slate-200/80 dark:border-white/10 bg-slate-950">
        {hasHeroCars ? (
          <Swiper
            modules={[Autoplay, Pagination]}
            pagination={{ clickable: true, dynamicBullets: true }}
            autoplay={{ delay: 6000, disableOnInteraction: false }}
            speed={800}
            loop={true}
            className="w-full h-full"
          >
            {heroCars.map((car, index) => {
              const imageUrl = car.fotos?.[0] || heroImage;
              return (
                <SwiperSlide
                  key={car.id}
                  onClick={() => navigate(`/auto/${car.id}`, { state: { auto: car } })}
                  className="relative h-full w-full cursor-pointer group select-none"
                >
                  {/* Imagen principal de fondo con optimización de LCP */}
                  <img
                    src={imageUrl}
                    alt={`${car.marca} ${car.modelo}`}
                    loading={index === 0 ? 'eager' : 'lazy'}
                    fetchPriority={index === 0 ? 'high' : 'auto'}
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                  />

                  {/* Degradado oscuro para máxima legibilidad */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10 sm:from-black/80 sm:via-black/20 sm:to-transparent" />

                  {/* Información del auto en el slide */}
                  <div className="absolute inset-0 flex flex-col justify-end p-5 sm:p-8 md:p-12 z-10">
                    <div className="max-w-2xl transform transition-transform duration-300 group-hover:translate-x-1">
                      <h2 className="font-['Fraunces'] text-2xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white drop-shadow-md leading-tight">
                        {car.marca}{' '}
                        <span className="text-accent-400 font-semibold">
                          {car.modelo}
                        </span>
                      </h2>
                      <p className="mt-1 sm:mt-1.5 text-xs sm:text-sm md:text-base font-medium text-slate-300 drop-shadow">
                        Año {car.anio}
                      </p>
                    </div>
                  </div>
                </SwiperSlide>
              );
            })}
          </Swiper>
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
