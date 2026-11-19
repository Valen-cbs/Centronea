import type { Swiper as SwiperInstance } from 'swiper';
import type { HeroCar } from './HeroSlide.jsx';
import { useMemo, useRef, useEffect } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/pagination';
import HeroSlide from './HeroSlide.jsx';
import { dedupeCarsById } from '../lib/carouselRotation.js';

/**
 * Sanitiza la lista de autos del Hero garantizando unicidad estricta por ID
 * para evitar duplicación de slides o clones rotos en Swiper.
 */
export const sanitizeHeroCars = dedupeCarsById;

export default function HeroCarousel({ cars }: { cars: readonly HeroCar[] }) {
  const swiperRef = useRef<SwiperInstance | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Garantizar unicidad estricta por ID para evitar duplicación de slides o clones rotos
  const uniqueCars = useMemo<HeroCar[]>(() => sanitizeHeroCars(cars), [cars]);

  // Pausar autoplay cuando el carrusel sale del viewport (scroll hacia abajo)
  // y reanudarlo inmediatamente al volver al header, ahorrando CPU/GPU y evitando desfasajes.
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        const swiper = swiperRef.current;
        if (!swiper?.autoplay) return;
        if (entry.isIntersecting) {
          if (!swiper.autoplay.running) {
            swiper.autoplay.start();
          }
        } else {
          if (swiper.autoplay.running) {
            swiper.autoplay.stop();
          }
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (uniqueCars.length === 0) return null;

  const canLoop = uniqueCars.length >= 3;
  // Key determinista: ante cambios en la lista de autos, Swiper se re-inicializa limpiamente
  const swiperKey = uniqueCars.map((c) => c.id).join('-');

  return (
    <div ref={containerRef} className="relative w-full h-full group">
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
        observer={true}
        observeParents={true}
        resizeObserver={true}
        className="w-full h-full select-none touch-pan-y"
      >
        {uniqueCars.map((car, index) => (
          <SwiperSlide key={car.id} className="relative w-full h-full overflow-hidden">
            <HeroSlide car={car} priority={index === 0} />
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  );
}
