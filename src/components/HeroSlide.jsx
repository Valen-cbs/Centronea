import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import heroImage from '../assets/hero-car.webp';

const preloadCarDetail = (id) => {
  import('../pages/CarDetail.jsx');
  if (id) {
    import('../services/catalogService.js').then((m) => m.fetchAndCachePhotos(id)).catch(() => {});
  }
};

export default function HeroSlide({ car, priority = false }) {
  const navigate = useNavigate();
  const pointerDownPos = useRef({ x: 0, y: 0 });
  const imageUrl = car.fotos?.[0] || heroImage;

  const handlePointerDown = (e) => {
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleClick = (e) => {
    if (e.detail === 0) {
      navigate(`/auto/${car.id}`, { state: { auto: car }, viewTransition: true });
      return;
    }
    const dist = Math.hypot(e.clientX - pointerDownPos.current.x, e.clientY - pointerDownPos.current.y);
    if (dist > 8) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    navigate(`/auto/${car.id}`, { state: { auto: car }, viewTransition: true });
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      onMouseEnter={() => preloadCarDetail(car?.id)}
      onTouchStart={() => preloadCarDetail(car?.id)}
      className="relative h-full w-full cursor-pointer group select-none overflow-hidden"
      style={{ contain: 'paint' }}
    >
      {/* Imagen principal de fondo con optimización de LCP y composición GPU */}
      <img
        src={imageUrl}
        alt={`${car.marca} ${car.modelo}`}
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover object-center transform-gpu will-change-transform motion-safe:transition-transform motion-safe:duration-500 md:group-hover:scale-105 pointer-events-none"
      />

      {/* Degradado oscuro para máxima legibilidad */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10 sm:from-black/80 sm:via-black/20 sm:to-transparent pointer-events-none" />

      {/* Información del auto en el slide */}
      <div className="absolute inset-0 flex flex-col justify-end p-5 sm:p-8 md:p-12 z-10 pointer-events-none">
        <div className="max-w-2xl transform-gpu transition-transform duration-300 md:group-hover:translate-x-1">
          <h2 className="font-['Fraunces'] text-2xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white leading-tight [text-shadow:_0_2px_10px_rgba(0,0,0,0.8)]">
            {car.marca}{' '}
            <span className="text-accent-400 font-semibold">
              {car.modelo}
            </span>
          </h2>
          <p className="mt-1 sm:mt-1.5 text-xs sm:text-sm md:text-base font-medium text-slate-300 [text-shadow:_0_1px_4px_rgba(0,0,0,0.7)]">
            Año {car.anio}
          </p>
        </div>
      </div>
    </div>
  );
}
