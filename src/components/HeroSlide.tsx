import { vehiclePhotoUrls } from '../lib/photoDisplayUrl.js';
import type { MouseEvent, PointerEvent } from 'react';
import type { PublicVehicleRow } from '../types/catalog.js';
import type { VehicleId, VehicleRevision } from '../types/catalog.js';
import { useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { catalogReturnFromLocation } from '../lib/catalogNavigation.js';
import heroImage from '../assets/hero-car.webp';

export type HeroCar = Pick<PublicVehicleRow, 'id' | 'marca' | 'modelo' | 'anio' | 'fotos' | 'revision' | 'photoRevision'>;

const preloadCarDetail = (id: VehicleId, revision?: VehicleRevision | null, photoRevision?: string) => {
  import('../pages/CarDetail.jsx');
  if (id) {
    import('../services/catalogService.js').then((m) => m.fetchAndCachePhotos(id, revision, photoRevision)).catch(() => {});
  }
};

export default function HeroSlide({ car, priority = false, loadPhoto = true, preloadPhoto = false, onPhotoSettled }: {
  car: HeroCar;
  priority?: boolean;
  loadPhoto?: boolean;
  preloadPhoto?: boolean;
  onPhotoSettled?: () => void;
}) {
  const location = useLocation();
  const pointerDownPos = useRef({ x: 0, y: 0 });
  const photos = car.fotos as string[] | null | undefined;
  const imageUrl = vehiclePhotoUrls.original(photos?.[0] || heroImage);

  const handlePointerDown = (e: PointerEvent<HTMLAnchorElement>) => {
    pointerDownPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.detail === 0) return;
    const dist = Math.hypot(e.clientX - pointerDownPos.current.x, e.clientY - pointerDownPos.current.y);
    if (dist > 8) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
  };

  return (
    <Link
      to={`/auto/${car.id}`}
      state={{ catalogKey: location.key, auto: car, catalogReturn: catalogReturnFromLocation(location) }}
      viewTransition
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      onMouseEnter={() => preloadCarDetail(car?.id, car?.revision, car?.photoRevision)}
      onTouchStart={() => preloadCarDetail(car?.id, car?.revision, car?.photoRevision)}
      className="relative block h-full w-full cursor-pointer group select-none overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-500"
    >
      {/* Imagen principal de fondo con optimización de LCP y composición GPU */}
      {loadPhoto && <img
        src={imageUrl}
        alt={`${car.marca} ${car.modelo}`}
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
        loading={priority || preloadPhoto ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'low'}
        decoding="async"
        onLoad={onPhotoSettled}
        onError={onPhotoSettled}
        className="absolute inset-0 w-full h-full object-cover object-center transform-gpu motion-safe:transition-transform motion-safe:duration-500 md:group-hover:scale-105 pointer-events-none"
      />}

      {/* Degradado oscuro para máxima legibilidad */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/10 sm:from-black/80 sm:via-black/20 sm:to-transparent pointer-events-none" />

      {/* Información del auto en el slide */}
      <div className="absolute inset-0 flex flex-col justify-end p-4 sm:p-6 lg:p-7 z-10 pointer-events-none">
        <div className="max-w-2xl transform-gpu transition-transform duration-300 md:group-hover:translate-x-1">
          <h2 className="text-xl xs:text-2xl sm:text-3xl 2xl:text-4xl font-bold tracking-tight text-white leading-tight [text-shadow:_0_2px_10px_rgba(0,0,0,0.8)]">
            {car.marca}{' '}
            <span className="text-accent-400 font-semibold">
              {car.modelo}
            </span>
          </h2>
          <p className="mt-1 text-xs sm:text-sm font-medium text-slate-300 [text-shadow:_0_1px_4px_rgba(0,0,0,0.7)]">
            Año {car.anio}
          </p>
        </div>
      </div>
    </Link>
  );
}
