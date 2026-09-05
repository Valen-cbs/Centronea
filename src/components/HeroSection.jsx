import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';

import SearchBar from './SearchBar.jsx';
import heroImage from '../assets/hero-car.png';

export default function HeroSection({ heroCars = [], searchQuery = '', onSearch }) {
  const navigate = useNavigate();
  const hasHeroCars = useMemo(() => Array.isArray(heroCars) && heroCars.length >= 3, [heroCars]);

  return (
    <section>
      {hasHeroCars ? (
        <div>
          {/* Carrusel de ancho completo, cinematográfico y full responsive */}
          <div className="relative w-full h-[280px] xs:h-[320px] sm:h-[400px] md:h-[460px] lg:h-[500px] rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-slate-200/80 dark:border-white/10 bg-slate-950">
            <Swiper
              modules={[Autoplay, Pagination]}
              pagination={{ clickable: true, dynamicBullets: true }}
              autoplay={{ delay: 6000, disableOnInteraction: false }}
              speed={800}
              loop={true}
              className="w-full h-full"
            >
              {heroCars.map((car) => {
                const imageUrl = car.fotos?.[0] || heroImage;
                return (
                  <SwiperSlide
                    key={car.id}
                    onClick={() => navigate(`/auto/${car.id}`)}
                    className="relative h-full w-full cursor-pointer group select-none"
                  >
                    {/* Imagen principal de fondo */}
                    <img
                      src={imageUrl}
                      alt={`${car.marca} ${car.modelo}`}
                      className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                    />

                    {/* Degradado oscuro para máxima legibilidad sin mezclar colores */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10 sm:from-black/80 sm:via-black/20 sm:to-transparent" />

                    {/* Solo nombre del vehículo y foto, limpio y elegante */}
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
          </div>

          {/* Barra de búsqueda debajo del carrusel */}
          <div className="mt-4 sm:mt-6 max-w-2xl mx-auto">
            <div className="glass-panel p-2.5 sm:p-4">
              <SearchBar value={searchQuery} onSearch={onSearch} />
            </div>
          </div>
        </div>
      ) : (
        /* Fallback Hero Card (cuando aún está cargando o no hay destacados) */
        <div className="glass-panel relative overflow-hidden p-6 sm:p-10 shadow-md">
          <div className="relative z-10 flex flex-col items-center text-center max-w-xl mx-auto space-y-4">
            <div className="h-16 w-36 sm:h-20 sm:w-44 flex items-center justify-center">
              <img
                src={heroImage}
                alt="Centronea Automotores"
                className="h-full w-full object-contain"
              />
            </div>
            <h1 className="font-['Fraunces'] text-2xl sm:text-4xl font-bold text-slate-950 dark:text-white">
              Catálogo de Autos
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-dm-300">
              Encontrá tu próximo vehículo con la mayor confianza y respaldo institucional.
            </p>
            <div className="w-full pt-2">
              <SearchBar value={searchQuery} onSearch={onSearch} />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
