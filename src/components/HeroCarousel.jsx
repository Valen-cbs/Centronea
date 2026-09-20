import React, { useMemo, useRef } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination } from 'swiper/modules';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import 'swiper/css';
import 'swiper/css/pagination';
import HeroSlide from './HeroSlide.jsx';

export default function HeroCarousel({ cars }) {
  const swiperRef = useRef(null);

  // Garantizar unicidad estricta por ID para evitar duplicación de slides o clones rotos
  const uniqueCars = useMemo(() => {
    if (!Array.isArray(cars)) return [];
    const seen = new Set();
    return cars.filter((c) => {
      if (!c?.id || seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  }, [cars]);

  if (uniqueCars.length === 0) return null;

  const canLoop = uniqueCars.length >= 3;
  // Key determinista: ante cambios en la lista de autos, Swiper se re-inicializa limpiamente
  const swiperKey = uniqueCars.map((c) => c.id).join('-');

  return (
    <div className="relative w-full h-full group">
      <Swiper
        key={swiperKey}
        onSwiper={(swiper) => {
          swiperRef.current = swiper;
        }}
        modules={[Autoplay, Pagination]}
        pagination={{ clickable: true, dynamicBullets: true }}
        autoplay={{ delay: 6000, disableOnInteraction: false }}
        speed={420}
        grabCursor={true}
        preventClicks={true}
        preventClicksPropagation={true}
        touchRatio={1}
        threshold={5}
        touchAngle={45}
        resistance={true}
        resistanceRatio={0.85}
        loop={canLoop}
        slidesPerView={1}
        spaceBetween={0}
        watchSlidesProgress
        className="w-full h-full select-none touch-pan-y"
      >
        {uniqueCars.map((car, index) => (
          <SwiperSlide key={car.id} className="relative w-full h-full overflow-hidden">
            <HeroSlide car={car} priority={index === 0} />
          </SwiperSlide>
        ))}
      </Swiper>

      {uniqueCars.length > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              swiperRef.current?.slidePrev();
            }}
            aria-label="Ver auto anterior"
            className="gallery-control left-3 sm:left-4 !z-30 transition-all duration-200 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5 pointer-events-none" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              swiperRef.current?.slideNext();
            }}
            aria-label="Ver auto siguiente"
            className="gallery-control right-3 sm:right-4 !z-30 transition-all duration-200 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus-visible:opacity-100 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5 pointer-events-none" />
          </button>
        </>
      )}
    </div>
  );
}
